import { useEffect, useRef, useState } from "react";
import { HINTS, qView, echoRows } from "../lib/diagnostic.js";

export default function DialogueCard({
  station,
  stationIndex,
  totalStations,
  answers,
  questionIndex,
  hintsOn,
  onAnswer,
  onNext,
  onPrevQuestion,
  onPrevStation,
  onClose,
  onToggleHints,
  reducedMotion,
}) {
  const isEcho = !!station.echo;
  const questions = station.questions || [];
  const safeQi = Math.max(0, Math.min(questionIndex, Math.max(questions.length - 1, 0)));
  const q = isEcho ? null : questions[safeQi] || null;
  const view = q ? qView(q, answers) : null;
  const isLast = !isEcho && safeQi >= questions.length - 1;

  const [error, setError] = useState(false);
  const [shaking, setShaking] = useState(false);
  const [shakeKey, setShakeKey] = useState(0);
  const bodyRef = useRef(null);
  const qRef = useRef(null);

  useEffect(() => {
    setError(false);
    setShaking(false);
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  }, [station.id, questionIndex]);

  function clearError() {
    if (error) setError(false);
  }

  function handleNext() {
    const ok = onNext();
    if (ok === false) {
      setError(true);
      setShaking(true);
      setShakeKey(function (k) {
        return k + 1;
      });
      if (qRef.current && qRef.current.scrollIntoView) {
        try {
          qRef.current.scrollIntoView({ block: "nearest", behavior: reducedMotion ? "auto" : "smooth" });
        } catch (e) {
          /* ignore */
        }
      }
      return;
    }
    setError(false);
  }

  // Escape 關卡
  useEffect(() => {
    function onEsc(e) {
      if (e.key === "Escape" && !e.defaultPrevented) {
        onClose();
      }
    }
    window.addEventListener("keydown", onEsc);
    return function () {
      window.removeEventListener("keydown", onEsc);
    };
  }, [onClose]);

  // 數字鍵 1–6 揀選項
  useEffect(() => {
    if (isEcho || !view || view.type !== "radio" || !view.opts) return undefined;
    function onKey(e) {
      if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
      const tag = (e.target && e.target.tagName) || "";
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (e.target && e.target.isContentEditable)) return;
      const n = parseInt(e.key, 10);
      if (n >= 1 && n <= view.opts.length) {
        e.preventDefault();
        clearError();
        onAnswer(q.id, view.opts[n - 1].v);
      }
    }
    window.addEventListener("keydown", onKey);
    return function () {
      window.removeEventListener("keydown", onKey);
    };
  }, [isEcho, view, q, onAnswer, error]);

  const errText = view && view.type === "radio" ? "請先揀一個答案。" : "請先填寫呢題。";

  return (
    <div className="card-layer" data-screen="journey-card">
      <section
        className={"dialogue-card" + (isEcho ? " is-echo" : "")}
        role="dialog"
        aria-modal="false"
        aria-labelledby="card-title"
        data-station={station.id}
      >
        <div className="sheet-grab" aria-hidden="true">
          <i />
        </div>
        <div className="card-head">
          <div className="card-head-main">
            <div className="card-kicker-row">
              <span className="kicker">{station.kicker}</span>
              <span className="card-count">
                第 {stationIndex + 1} / {totalStations} 站
              </span>
            </div>
            <h2 id="card-title">{station.title}</h2>
            <p className="lead card-intro">{station.intro}</p>
          </div>
          <button type="button" className="card-close" data-act="close-card" onClick={onClose} aria-label="返回世界">
            <span aria-hidden="true">×</span>
            <span className="card-close-txt">返回世界</span>
          </button>
        </div>

        <div className="card-body" ref={bodyRef}>
          {isEcho ? (
            <>
              <div className="echo-list" data-testid="echo-list">
                {echoRows(answers).map(function (row, i) {
                  return (
                    <div className={"echo-row" + (row.empty ? " empty" : "")} key={i}>
                      <b>{row.label}</b>
                      <p>{row.empty ? "（未填）" : row.val}</p>
                    </div>
                  );
                })}
              </div>
              <p className="note-small">覺得講中咗，就直接繼續；想修改，按「上一站」。</p>
            </>
          ) : q && view ? (
            <div
              className={"q-wrap" + (error ? " err" : "") + (shaking ? " shake" : "")}
              key={station.id + "-" + safeQi + "-" + shakeKey}
              ref={qRef}
            >
              <div className="q-meta">
                <span className="q-count" data-testid="question-count">
                  第 {safeQi + 1} / {questions.length} 題
                </span>
                {view.required ? <span className="q-badge required">必答</span> : <span className="q-badge optional">可略</span>}
              </div>
              <div className="q-label" data-testid="question-label">
                {view.label}
              </div>

              {HINTS[q.id] ? (
                <div className="hint-row">
                  <button
                    type="button"
                    className={"hint-toggle" + (hintsOn ? " is-open" : "")}
                    data-act="toggle-hints"
                    aria-expanded={hintsOn}
                    onClick={onToggleHints}
                  >
                    <span className="hint-tag">AI 說明</span>
                    <span className="hint-toggle-text">{hintsOn ? "收起" : "展開"}</span>
                    <span className="hint-chev" aria-hidden="true">
                      {hintsOn ? "▲" : "▼"}
                    </span>
                  </button>
                </div>
              ) : null}

              {hintsOn && HINTS[q.id] ? (
                <div className="hint-box" data-testid="hint-box" role="note">
                  <span className="hint-text">{HINTS[q.id]}</span>
                </div>
              ) : null}

              {view.type === "text" ? (
                <div className="field">
                  <input
                    id={"q-" + q.id}
                    data-q={q.id}
                    type="text"
                    value={answers[q.id] || ""}
                    placeholder={view.ph || ""}
                    autoComplete="off"
                    spellCheck="false"
                    onChange={function (e) {
                      clearError();
                      onAnswer(q.id, e.target.value);
                    }}
                    onKeyDown={function (e) {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleNext();
                      }
                    }}
                  />
                </div>
              ) : view.type === "textarea" ? (
                <div className="field">
                  <textarea
                    id={"q-" + q.id}
                    data-q={q.id}
                    rows={view.rows || 3}
                    value={answers[q.id] || ""}
                    placeholder={view.ph || ""}
                    onChange={function (e) {
                      clearError();
                      onAnswer(q.id, e.target.value);
                    }}
                    onKeyDown={function (e) {
                      if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                        e.preventDefault();
                        handleNext();
                      }
                    }}
                  />
                </div>
              ) : (
                <div className="opts" role="radiogroup" aria-label={view.label}>
                  {view.opts.map(function (o, i) {
                    const selected = answers[q.id] === o.v;
                    return (
                      <button
                        type="button"
                        key={o.v}
                        className={"opt" + (selected ? " sel" : "")}
                        role="radio"
                        aria-checked={selected}
                        data-q={q.id}
                        data-value={o.v}
                        onClick={function () {
                          clearError();
                          onAnswer(q.id, o.v);
                        }}
                      >
                        <span className="opt-key" aria-hidden="true">
                          {i + 1}
                        </span>
                        <span className="opt-txt">{o.t}</span>
                        <span className="opt-radio" aria-hidden="true" />
                      </button>
                    );
                  })}
                </div>
              )}

              {error ? (
                <div className="err-msg" role="alert" data-testid="error-msg">
                  {errText}
                </div>
              ) : null}
            </div>
          ) : (
            <p className="lead">呢一站冇問題，繼續就得。</p>
          )}
        </div>

        <footer className="card-nav">
          {isEcho ? (
            <>
              <button
                type="button"
                className="btn btn-ghost btn-nav"
                data-act="prev-station"
                onClick={onPrevStation}
                style={{ visibility: stationIndex === 0 ? "hidden" : "visible" }}
              >
                上一站
              </button>
              <button type="button" className="btn btn-primary btn-nav" data-act="echo-continue" onClick={handleNext}>
                係，繼續
              </button>
            </>
          ) : (
            <>
              {safeQi > 0 ? (
                <button type="button" className="btn btn-ghost btn-nav" data-act="prev-question" onClick={onPrevQuestion}>
                  上一題
                </button>
              ) : stationIndex > 0 ? (
                <button type="button" className="btn btn-ghost btn-nav" data-act="prev-station" onClick={onPrevStation}>
                  上一站
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                className="btn btn-primary btn-nav"
                data-act={isLast ? "finish-station" : "next-question"}
                onClick={handleNext}
              >
                {isLast ? "完成此站" : "下一題"}
              </button>
            </>
          )}
        </footer>
      </section>
    </div>
  );
}
