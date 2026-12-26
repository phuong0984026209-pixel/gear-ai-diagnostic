#!/usr/bin/env python3
"""Pipeline backtest runner for the Delic multi-repo platform (schema v1.0).

Purpose
-------
Turn "there is a content check before delivery" into a re-runnable mechanism.
One shared runner lives here; each repo/pipeline keeps its own executable case
file.  A case file lists real, objective checks (commands plus expectations) and
this runner executes them without a shell, records evidence, and returns a
single deterministic verdict.

Usage
-----
    python3 scripts/pipeline_backtest.py --cases <case-file> \
        [--repo-root <path>] [--dry-run] [--json-out <path>]

Exit codes
----------
    0  every required case passed (``pass: true``)
    1  at least one required case failed / timed out / errored (``pass: false``)
    2  invalid input or verdict impossible (``blocked: true``); no case is run

Case-file schema (schema_version "1.0")
---------------------------------------
    {
      "schema_version": "1.0",
      "repo": "<repo name>",
      "pipeline": "<pipeline name>",
      "cases": [
        {
          "id": "<unique id>",
          "title": "<human title>",
          "required": true,
          "command": ["python3", "scripts/example.py"],
          "cwd": "<repo-relative dir, optional>",
          "timeout_sec": 120,
          "expect": {
            "exit_code": 0,
            "stdout_contains": ["..."],
            "stdout_not_contains": ["..."],
            "artifacts": [{"path": "<repo-relative file>", "sha256": "<64 hex>"}]
          }
        }
      ]
    }

Unknown keys, wrong types, unsafe paths and duplicate case ids reject the whole
file (exit 2, ``BLOCKED``) before any case executes.  ``command`` entries are
passed directly to ``subprocess.Popen`` as an argv list with ``shell=False``;
nothing from a case file is ever re-parsed by a shell or passed to ``eval``.
The only other commands the runner itself invokes are read-only ``git`` queries
for the standard platform_verify-style metadata block.

Evidence boundary (important)
-----------------------------
The stdout/stderr SHA-256 values prove *what the output was at that moment*.
They do not prove that the command actually did the right thing, that it was not
bypassed, or that the case is a sufficient test.  Case files must be reviewed by
a human; hashes detect drift and accidental tampering, not intent.  The runner
is not a sandbox: a case command runs with the invoking user's privileges and
network access, so only run case files that have been reviewed and trusted.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
import re
import signal
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

SCHEMA_VERSION = "1.0"
MAX_EVIDENCE_LINES = 40
MAX_EVIDENCE_LINE_CHARS = 500
HEX64_RE = re.compile(r"^[0-9a-fA-F]{64}$")

TOP_ALLOWED = {"schema_version", "repo", "pipeline", "cases"}
CASE_ALLOWED = {
    "id",
    "title",
    "required",
    "command",
    "cwd",
    "timeout_sec",
    "expect",
}
EXPECT_ALLOWED = {"exit_code", "stdout_contains", "stdout_not_contains", "artifacts"}
ARTIFACT_ALLOWED = {"path", "sha256"}


class ValidationError(Exception):
    """Raised when a case file cannot be safely executed."""


# ---------------------------------------------------------------------------
# generic helpers
# ---------------------------------------------------------------------------
def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def git_out(repo_root: Path, *args: str) -> str:
    try:
        res = subprocess.run(
            ["git", "-C", str(repo_root), *args],
            capture_output=True,
            text=True,
            check=False,
        )
    except OSError:
        return ""
    return res.stdout.strip()


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def detect_repo_root(explicit: str | None) -> Path:
    if explicit:
        root = Path(explicit).expanduser().resolve()
        if not root.is_dir():
            raise ValidationError(f"repo root is not a directory: {root}")
        return root
    cwd = Path.cwd().resolve()
    top = git_out(cwd, "rev-parse", "--show-toplevel")
    if top:
        candidate = Path(top).resolve()
        if candidate.is_dir():
            return candidate
    return cwd


def resolve_inside(root: Path, rel: str, label: str) -> Path:
    """Resolve a repo-relative path and refuse anything that escapes ``root``."""
    if not isinstance(rel, str) or not rel.strip():
        raise ValidationError(f"{label} must be a non-empty string")
    if "\x00" in rel:
        raise ValidationError(f"{label} contains a NUL byte")
    p = Path(rel)
    if p.is_absolute():
        raise ValidationError(f"{label} must be repo-relative, got absolute path: {rel}")
    target = (root / p).resolve()
    try:
        target.relative_to(root)
    except ValueError:
        raise ValidationError(f"{label} escapes repo root: {rel}") from None
    return target


def evidence_block(raw: bytes) -> dict:
    text = raw.decode("utf-8", "replace")
    lines = text.splitlines()
    total = len(lines)

    def clip(line: str) -> str:
        if len(line) <= MAX_EVIDENCE_LINE_CHARS:
            return line
        return line[:MAX_EVIDENCE_LINE_CHARS] + "…[truncated]"

    if total <= MAX_EVIDENCE_LINES:
        head = [clip(x) for x in lines]
        tail: list[str] = []
        truncated = False
    else:
        half = MAX_EVIDENCE_LINES // 2
        head = [clip(x) for x in lines[:half]]
        tail = [clip(x) for x in lines[-half:]]
        truncated = True
    return {
        "bytes": len(raw),
        "total_lines": total,
        "sha256": sha256_bytes(raw),
        "truncated": truncated,
        "head": head,
        "tail": tail,
    }


# ---------------------------------------------------------------------------
# case-file validation
# ---------------------------------------------------------------------------
def _require_keys(obj: dict, required: set, allowed: set, where: str) -> None:
    missing = sorted(required - set(obj))
    unknown = sorted(set(obj) - allowed)
    if missing:
        raise ValidationError(f"{where}: missing required key(s): {', '.join(missing)}")
    if unknown:
        raise ValidationError(f"{where}: unknown key(s): {', '.join(unknown)}")


def _non_empty_string(value, label: str) -> str:
    if not isinstance(value, str) or not value.strip():
        raise ValidationError(f"{label} must be a non-empty string")
    return value


def _string_list(value, label: str) -> list:
    if not isinstance(value, list):
        raise ValidationError(f"{label} must be a list of strings")
    out = []
    for i, item in enumerate(value):
        if not isinstance(item, str) or not item:
            raise ValidationError(f"{label}[{i}] must be a non-empty string")
        out.append(item)
    return out


def validate_case_file(data, repo_root: Path) -> dict:
    if not isinstance(data, dict):
        raise ValidationError("case file root must be a JSON object")
    _require_keys(data, TOP_ALLOWED, TOP_ALLOWED, "case file")
    if data["schema_version"] != SCHEMA_VERSION:
        raise ValidationError(
            f"schema_version must be {SCHEMA_VERSION!r}, got {data['schema_version']!r}"
        )
    repo = _non_empty_string(data["repo"], "repo")
    pipeline = _non_empty_string(data["pipeline"], "pipeline")

    cases = data["cases"]
    if not isinstance(cases, list) or not cases:
        raise ValidationError("cases must be a non-empty list")

    normalized: list[dict] = []
    seen_ids: set[str] = set()
    for index, raw_case in enumerate(cases):
        where = f"cases[{index}]"
        if not isinstance(raw_case, dict):
            raise ValidationError(f"{where} must be an object")
        _require_keys(
            raw_case,
            {"id", "title", "required", "command", "timeout_sec", "expect"},
            CASE_ALLOWED,
            where,
        )

        case_id = _non_empty_string(raw_case["id"], f"{where}.id")
        if case_id in seen_ids:
            raise ValidationError(f"{where}.id is duplicated: {case_id}")
        seen_ids.add(case_id)

        title = _non_empty_string(raw_case["title"], f"{where}.title")

        required = raw_case["required"]
        if not isinstance(required, bool):
            raise ValidationError(f"{where}.required must be a boolean")

        command = raw_case["command"]
        if not isinstance(command, list) or not command:
            raise ValidationError(f"{where}.command must be a non-empty list")
        for i, token in enumerate(command):
            if not isinstance(token, str) or not token:
                raise ValidationError(f"{where}.command[{i}] must be a non-empty string")
            if "\x00" in token:
                raise ValidationError(f"{where}.command[{i}] contains a NUL byte")

        if "cwd" in raw_case:
            cwd_rel = raw_case["cwd"]
            if not isinstance(cwd_rel, str) or not cwd_rel:
                raise ValidationError(f"{where}.cwd must be a non-empty string")
            cwd_path = resolve_inside(repo_root, cwd_rel, f"{where}.cwd")
            if not cwd_path.is_dir():
                raise ValidationError(f"{where}.cwd is not a directory: {cwd_rel}")
        else:
            cwd_rel = "."
            cwd_path = repo_root

        timeout_sec = raw_case["timeout_sec"]
        if isinstance(timeout_sec, bool) or not isinstance(timeout_sec, (int, float)):
            raise ValidationError(f"{where}.timeout_sec must be a number")
        if not math.isfinite(timeout_sec) or timeout_sec <= 0:
            raise ValidationError(f"{where}.timeout_sec must be a positive finite number")

        expect = raw_case["expect"]
        if not isinstance(expect, dict):
            raise ValidationError(f"{where}.expect must be an object")
        _require_keys(expect, {"exit_code"}, EXPECT_ALLOWED, f"{where}.expect")
        expected_exit = expect["exit_code"]
        if isinstance(expected_exit, bool) or not isinstance(expected_exit, int):
            raise ValidationError(f"{where}.expect.exit_code must be an integer")

        stdout_contains = (
            _string_list(expect["stdout_contains"], f"{where}.expect.stdout_contains")
            if "stdout_contains" in expect
            else []
        )
        stdout_not_contains = (
            _string_list(
                expect["stdout_not_contains"], f"{where}.expect.stdout_not_contains"
            )
            if "stdout_not_contains" in expect
            else []
        )

        artifacts: list[dict] = []
        if "artifacts" in expect:
            raw_artifacts = expect["artifacts"]
            if not isinstance(raw_artifacts, list):
                raise ValidationError(f"{where}.expect.artifacts must be a list")
            for j, art in enumerate(raw_artifacts):
                awhere = f"{where}.expect.artifacts[{j}]"
                if not isinstance(art, dict):
                    raise ValidationError(f"{awhere} must be an object")
                _require_keys(art, {"path"}, ARTIFACT_ALLOWED, awhere)
                art_rel = _non_empty_string(art["path"], f"{awhere}.path")
                art_path = resolve_inside(repo_root, art_rel, f"{awhere}.path")
                expected_sha = None
                if "sha256" in art:
                    expected_sha = art["sha256"]
                    if not isinstance(expected_sha, str) or not HEX64_RE.fullmatch(
                        expected_sha
                    ):
                        raise ValidationError(
                            f"{awhere}.sha256 must be a 64-character hex string"
                        )
                    expected_sha = expected_sha.lower()
                artifacts.append(
                    {
                        "path": art_rel,
                        "resolved": art_path,
                        "sha256_expected": expected_sha,
                    }
                )

        normalized.append(
            {
                "id": case_id,
                "title": title,
                "required": required,
                "command": list(command),
                "cwd": cwd_rel,
                "cwd_resolved": cwd_path,
                "timeout_sec": timeout_sec,
                "expect": {
                    "exit_code": expected_exit,
                    "stdout_contains": stdout_contains,
                    "stdout_not_contains": stdout_not_contains,
                    "artifacts": artifacts,
                },
            }
        )

    return {
        "schema_version": SCHEMA_VERSION,
        "repo": repo,
        "pipeline": pipeline,
        "cases": normalized,
    }


# ---------------------------------------------------------------------------
# execution
# ---------------------------------------------------------------------------
def _kill_process_group(proc: subprocess.Popen) -> None:
    if os.name == "posix":
        try:
            os.killpg(os.getpgid(proc.pid), signal.SIGKILL)
        except (ProcessLookupError, PermissionError, OSError):
            pass
    try:
        proc.kill()
    except (ProcessLookupError, OSError):
        pass


def run_case(case: dict, repo_root: Path) -> dict:
    started = time.monotonic()
    timed_out = False
    spawn_error: str | None = None
    stdout_raw = b""
    stderr_raw = b""
    exit_code: int | None = None

    try:
        proc = subprocess.Popen(
            case["command"],
            cwd=str(case["cwd_resolved"]),
            stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            start_new_session=(os.name == "posix"),
        )
    except OSError as exc:
        spawn_error = f"{type(exc).__name__}: {exc}"
        proc = None

    if proc is not None:
        try:
            stdout_raw, stderr_raw = proc.communicate(timeout=float(case["timeout_sec"]))
            exit_code = proc.returncode
        except subprocess.TimeoutExpired:
            timed_out = True
            _kill_process_group(proc)
            try:
                stdout_raw, stderr_raw = proc.communicate(timeout=10)
            except subprocess.TimeoutExpired:
                stdout_raw, stderr_raw = b"", b""
            exit_code = proc.returncode

    duration = round(time.monotonic() - started, 3)
    stdout_text = stdout_raw.decode("utf-8", "replace")
    stderr_text = stderr_raw.decode("utf-8", "replace")

    reasons: list[str] = []
    checks: dict = {
        "exit_code": {
            "expected": case["expect"]["exit_code"],
            "actual": exit_code,
            "ok": exit_code == case["expect"]["exit_code"],
        },
        "stdout_contains": [],
        "stdout_not_contains": [],
        "artifacts": [],
    }

    if timed_out:
        reasons.append(f"TIMEOUT after {case['timeout_sec']}s; process group killed")
    elif spawn_error is not None:
        reasons.append(f"could not start command: {spawn_error}")
    elif exit_code != case["expect"]["exit_code"]:
        reasons.append(
            f"exit_code expected {case['expect']['exit_code']}, got {exit_code}"
        )

    for needle in case["expect"]["stdout_contains"]:
        found = needle in stdout_text
        checks["stdout_contains"].append({"needle": needle, "found": found})
        if not found:
            reasons.append(f"stdout missing expected substring: {needle!r}")

    for needle in case["expect"]["stdout_not_contains"]:
        present = needle in stdout_text
        checks["stdout_not_contains"].append({"needle": needle, "present": present})
        if present:
            reasons.append(f"stdout contains forbidden substring: {needle!r}")

    for art in case["expect"]["artifacts"]:
        path: Path = art["resolved"]
        exists = path.is_file()
        actual_sha = sha256_file(path) if exists else None
        expected_sha = art["sha256_expected"]
        if not exists:
            match = False
            reasons.append(f"artifact missing: {art['path']}")
        elif expected_sha is None:
            match = True
        else:
            match = actual_sha == expected_sha
            if not match:
                reasons.append(
                    f"artifact sha256 mismatch: {art['path']} "
                    f"expected {expected_sha}, actual {actual_sha}"
                )
        checks["artifacts"].append(
            {
                "path": art["path"],
                "exists": exists,
                "sha256_expected": expected_sha,
                "sha256_actual": actual_sha,
                "match": match,
            }
        )

    all_expectations_ok = (
        checks["exit_code"]["ok"]
        and all(x["found"] for x in checks["stdout_contains"])
        and not any(x["present"] for x in checks["stdout_not_contains"])
        and all(x["match"] for x in checks["artifacts"])
    )

    if timed_out:
        status = "TIMEOUT"
    elif spawn_error is not None:
        status = "ERROR"
    elif all_expectations_ok:
        status = "PASS"
    else:
        status = "FAIL"

    command_json = json.dumps(case["command"], ensure_ascii=False, separators=(",", ":"))
    return {
        "id": case["id"],
        "title": case["title"],
        "required": case["required"],
        "command": case["command"],
        "command_sha256": sha256_bytes(command_json.encode("utf-8")),
        "cwd": case["cwd"],
        "timeout_sec": case["timeout_sec"],
        "status": status,
        "exit_code": exit_code,
        "duration_sec": duration,
        "stdout": evidence_block(stdout_raw),
        "stderr": evidence_block(stderr_raw),
        "checks": checks,
        "reasons": reasons,
        "spawn_error": spawn_error,
    }


# ---------------------------------------------------------------------------
# main
# ---------------------------------------------------------------------------
def metadata(repo_root: Path, repo_name: str) -> dict:
    return {
        "schema_version": SCHEMA_VERSION,
        "repo": repo_name,
        "repo_root": str(repo_root),
        "branch": git_out(repo_root, "rev-parse", "--abbrev-ref", "HEAD"),
        "head_sha": git_out(repo_root, "rev-parse", "--short=8", "HEAD"),
        "remote_url": git_out(repo_root, "remote", "get-url", "origin"),
    }


def emit(payload: dict, json_out: str | None) -> int:
    text = json.dumps(payload, ensure_ascii=False, indent=2)
    print(text)
    if json_out:
        out_path = Path(json_out).expanduser()
        try:
            out_path.parent.mkdir(parents=True, exist_ok=True)
            out_path.write_text(text + "\n", encoding="utf-8")
        except OSError as exc:
            print(f"ERROR: cannot write --json-out {out_path}: {exc}", file=sys.stderr)
            return 2
    return 0


def blocked_payload(repo_root: Path, reason: str, cases_path: str | None) -> dict:
    payload = metadata(repo_root, repo_root.name)
    payload.update(
        {
            "pipeline": None,
            "case_file": cases_path,
            "mode": "blocked",
            "status": "BLOCKED",
            "blocked": True,
            "blocked_reason": reason,
            "summary": None,
            "cases": [],
            "pass": False,
        }
    )
    return payload


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Run a schema v1.0 pipeline backtest case file."
    )
    parser.add_argument("--cases", required=True, help="Path to the JSON case file")
    parser.add_argument(
        "--repo-root", default=None, help="Repository root (default: git top-level or cwd)"
    )
    parser.add_argument(
        "--dry-run", action="store_true", help="Validate and list cases without executing"
    )
    parser.add_argument("--json-out", default=None, help="Also write the JSON result here")
    args = parser.parse_args(argv)

    try:
        repo_root = detect_repo_root(args.repo_root)
    except ValidationError as exc:
        # No usable repo root: still answer with a deterministic BLOCKED JSON.
        fake_root = Path(args.repo_root or ".").expanduser().resolve()
        payload = {
            "schema_version": SCHEMA_VERSION,
            "repo": None,
            "repo_root": str(fake_root),
            "branch": "",
            "head_sha": "",
            "remote_url": "",
            "pipeline": None,
            "case_file": args.cases,
            "mode": "blocked",
            "status": "BLOCKED",
            "blocked": True,
            "blocked_reason": str(exc),
            "summary": None,
            "cases": [],
            "pass": False,
        }
        print(f"BLOCKED: {exc}", file=sys.stderr)
        emit(payload, args.json_out)
        return 2

    cases_path = Path(args.cases).expanduser()
    if not cases_path.is_file():
        reason = f"case file not found: {cases_path}"
        print(f"BLOCKED: {reason}", file=sys.stderr)
        emit(blocked_payload(repo_root, reason, str(cases_path)), args.json_out)
        return 2

    try:
        raw_bytes = cases_path.read_bytes()
    except OSError as exc:
        reason = f"cannot read case file {cases_path}: {exc}"
        print(f"BLOCKED: {reason}", file=sys.stderr)
        emit(blocked_payload(repo_root, reason, str(cases_path)), args.json_out)
        return 2

    try:
        data = json.loads(raw_bytes.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        reason = f"invalid JSON in {cases_path}: {exc}"
        print(f"BLOCKED: {reason}", file=sys.stderr)
        emit(blocked_payload(repo_root, reason, str(cases_path)), args.json_out)
        return 2

    try:
        case_file = validate_case_file(data, repo_root)
    except ValidationError as exc:
        reason = str(exc)
        print(f"BLOCKED: {reason}", file=sys.stderr)
        payload = blocked_payload(repo_root, reason, str(cases_path))
        if isinstance(data, dict):
            if isinstance(data.get("repo"), str) and data["repo"].strip():
                payload["repo"] = data["repo"]
            if isinstance(data.get("pipeline"), str) and data["pipeline"].strip():
                payload["pipeline"] = data["pipeline"]
        emit(payload, args.json_out)
        return 2

    normalized_cases = case_file["cases"]
    started_at = utc_now()

    if args.dry_run:
        planned = [
            {
                "id": c["id"],
                "title": c["title"],
                "required": c["required"],
                "command": c["command"],
                "cwd": c["cwd"],
                "timeout_sec": c["timeout_sec"],
                "status": "PLANNED",
            }
            for c in normalized_cases
        ]
        payload = metadata(repo_root, case_file["repo"])
        payload.update(
            {
                "pipeline": case_file["pipeline"],
                "case_file": str(cases_path),
                "case_file_sha256": sha256_bytes(raw_bytes),
                "mode": "dry-run",
                "status": "DRY-RUN",
                "blocked": False,
                "blocked_reason": None,
                "started_at": started_at,
                "finished_at": utc_now(),
                "summary": {
                    "total": len(planned),
                    "required": sum(1 for c in planned if c["required"]),
                    "planned": len(planned),
                    "executed": 0,
                },
                "cases": planned,
                "pass": None,
            }
        )
        emit_rc = emit(payload, args.json_out)
        return 0 if emit_rc == 0 else 2

    results: list[dict] = []
    for case in normalized_cases:
        results.append(run_case(case, repo_root))

    required = [r for r in results if r["required"]]
    required_failed = [r for r in required if r["status"] != "PASS"]
    passed = sum(1 for r in results if r["status"] == "PASS")
    failed = sum(1 for r in results if r["status"] == "FAIL")
    timed_out = sum(1 for r in results if r["status"] == "TIMEOUT")
    errored = sum(1 for r in results if r["status"] == "ERROR")
    overall_pass = not required_failed

    payload = metadata(repo_root, case_file["repo"])
    payload.update(
        {
            "pipeline": case_file["pipeline"],
            "case_file": str(cases_path),
            "case_file_sha256": sha256_bytes(raw_bytes),
            "mode": "run",
            "status": "PASS" if overall_pass else "FAIL",
            "blocked": False,
            "blocked_reason": None,
            "started_at": started_at,
            "finished_at": utc_now(),
            "summary": {
                "total": len(results),
                "required": len(required),
                "passed": passed,
                "failed": failed,
                "timed_out": timed_out,
                "errors": errored,
                "required_failed": len(required_failed),
                "duration_sec": round(
                    sum(r["duration_sec"] for r in results), 3
                ),
            },
            "cases": results,
            "pass": overall_pass,
        }
    )
    emit_rc = emit(payload, args.json_out)
    if emit_rc != 0:
        return 2
    return 0 if overall_pass else 1


if __name__ == "__main__":
    sys.exit(main())
