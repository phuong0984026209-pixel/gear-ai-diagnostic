import { ANGLES, ANGLE_ORDER, isAngleComplete } from "../lib/diagnostic.js";
import { GEM_COLORS } from "../game/stationMeta.js";

export default function GameHud({
  steps,
  stationIndex,
  currentStation,
  answers,
  muted,
  onToggleMute,
  onPrevStation,
  onGoToStation,
  onOpenReport,
  allRequiredDone,
  cardOpen,
  buttonLabel,
  gemRefs,
}) {
  const total = steps.length || 1;
  const idx = Math.max(0, Math.min(stationIndex, total - 1));
  return (
    <>
      <header className="hud">
        <div className="hud-left">
          <div className="hud-station glass">
            <span className="hud-brand">GEAR 目的探索之旅</span>
            <span className="hud-count" data-testid="hud-progress">
              第 {idx + 1} / {total} 站
            </span>
            {currentStation ? <span className="hud-current">{currentStation.title}</span> : null}
          </div>
          <div className="gem-slots" aria-label="四角度寶石槽">
            {ANGLE_ORDER.map(function (k) {
              const on = isAngleComplete(k, answers);
              return (
                <span
                  key={k}
                  ref={function (el) {
                    if (gemRefs) gemRefs.current[k] = el;
                  }}
                  className={"gem-slot" + (on ? " is-on" : "")}
                  data-gem={k}
                  data-on={on ? "1" : "0"}
                  title={ANGLES[k].name + "寶石"}
                  style={{ "--gem": GEM_COLORS[k] }}
                >
                  <b>{k}</b>
                  <i>{ANGLES[k].name}</i>
                </span>
              );
            })}
          </div>
        </div>
        <div className="hud-right">
          <button
            type="button"
            className="hud-btn"
            data-act="mute"
            onClick={onToggleMute}
            aria-pressed={muted}
            title={muted ? "開啟音效" : "靜音"}
          >
            {muted ? "音效關" : "音效開"}
          </button>
          <a className="hud-btn" href="classic.html" data-act="classic">
            文字版
          </a>
          <button type="button" className="hud-btn" data-act="prev-station" onClick={onPrevStation} disabled={idx === 0}>
            上一站
          </button>
        </div>
      </header>

      {!cardOpen ? (
        <div className="hud-bottom">
          <div className="hud-bottom-inner">
            <span className="move-hint">方向鍵／WASD、或點擊地面移動；行到站點會自動開始。</span>
            <div className="hud-bottom-actions">
              {allRequiredDone ? (
                <button type="button" className="btn btn-ghost btn-dark" data-act="goto-report" onClick={onOpenReport}>
                  查看報告
                </button>
              ) : null}
              <button type="button" className="btn btn-primary btn-glow" data-act="goto-station" onClick={onGoToStation}>
                {buttonLabel}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
