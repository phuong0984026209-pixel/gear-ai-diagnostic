#!/usr/bin/env python3
"""成品契約檢查（gear-ai-diagnostic 遊戲版）：
- classic.html 與原 v1.0 正本逐 byte 一致（SHA256 pin）
- root index.html 存在、>1MB、含關鍵內容、無靜態外部 href/src
"""
import hashlib
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CLASSIC_SHA = "ab520ee53881bff8c6b8042f7fe5b7abf9e42e323091eee1573b1968b1e0b8b3"
ok = True


def check(name, cond, detail=""):
    global ok
    print(("PASS " if cond else "FAIL ") + name + ((" " + str(detail)[:160]) if detail and not cond else ""))
    if not cond:
        ok = False


classic = ROOT / "classic.html"
idx = ROOT / "index.html"
check("classic.html 存在", classic.is_file())
if classic.is_file():
    sha = hashlib.sha256(classic.read_bytes()).hexdigest()
    check("classic.html SHA256 pin = 原 v1.0", sha == CLASSIC_SHA, sha)

check("root index.html 存在", idx.is_file())
if idx.is_file():
    data = idx.read_bytes()
    html = data.decode("utf-8", "replace")
    check("root index.html 大小 > 1MB", len(data) > 1024 * 1024, str(len(data)))
    for marker in ["GEAR 目的探索之旅", "85293841048", "delicclub@gmail.com", "classic.html"]:
        check("index.html 含 " + marker, marker in html)
    ext = re.findall(r"""(?:src|href)=["'](?:https?:)?//[^"']+["']""", html)
    check("index.html 無靜態外部 href/src", len(ext) == 0, str(ext[:3]))
    check("index.html CSS 無外部 url(http", "url(http" not in html and "url('http" not in html and 'url("http' not in html and "url(//" not in html)

print("RESULT: " + ("PASS" if ok else "FAIL"))
sys.exit(0 if ok else 1)
