import { CONFIG } from "../data/content.js";
import { GEM_COLORS } from "../game/stationMeta.js";

const ANGLE_CHIPS = [
  { k: "G", name: "目標", text: "你點知 AI 真係幫到你嗰件事？" },
  { k: "E", name: "架構", text: "你做得好嘅判斷，而家放喺邊？" },
  { k: "A", name: "代理", text: "邊部分你想自己做？邊部分交俾 AI？" },
  { k: "R", name: "例行", text: "點樣驗證，再改善下一次？" },
];

export default function Landing({ hasSaved, savedInfo, onStart, onResume, onRestart }) {
  return (
    <div className="landing" data-screen="landing">
      <section className="landing-card" aria-labelledby="landing-title">
        <div className="landing-top">
          <span className="landing-brand">{CONFIG.brand}</span>
          <span className="landing-tag">AI 顧問 · 初步診斷</span>
        </div>

        <div className="landing-eyebrow">
          <span className="eyebrow-name">GEAR 目的探索之旅</span>
          <span className="eyebrow-sub">由你心底想做嘅事開始 · AI 顧問初步診斷</span>
        </div>

        <h1 id="landing-title" className="landing-title">
          先諗清楚你心底想做嘅事，再諗 AI 點幫你。
        </h1>

        <p className="landing-sub">
          先整理目的（目的／現況／目的整理），再用 GEAR 四角度（G 目標／E 架構／A 代理／R 例行）評估，最後出報告。約 8–10 分鐘、8 站（創業加問 1 站）。
        </p>

        <div className="angle-chips" aria-label="GEAR 四角度">
          {ANGLE_CHIPS.map(function (c) {
            return (
              <div className="angle-chip" key={c.k}>
                <span className="chip-gem" style={{ "--gem": GEM_COLORS[c.k] }}>
                  {c.k}
                </span>
                <span className="chip-copy">
                  <b>
                    {c.k} · {c.name}
                  </b>
                  <span>{c.text}</span>
                </span>
              </div>
            );
          })}
        </div>

        <div className="landing-meta">
          <span>
            <b>約 8–10 分鐘</b>
          </span>
          <span>
            <b>8 站（創業加問 1 站）</b>
          </span>
          <span>
            <b>12 題評分</b>
          </span>
          <span>
            <b>即時診斷</b>
          </span>
        </div>

        <p className="landing-privacy">
          <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" focusable="false">
            <path
              d="M12 2.5 4.5 5.4v5.8c0 4.6 3.1 8.9 7.5 10.3 4.4-1.4 7.5-5.7 7.5-10.3V5.4L12 2.5Zm0 2.1 5.5 2.1v4.5c0 3.5-2.3 6.9-5.5 8.1-3.2-1.2-5.5-4.6-5.5-8.1V6.7L12 4.6Zm-.9 3.2v4.4H8.6v1.8h2.5v2.1h1.8V14h2.5v-1.8h-2.5V7.8h-1.8Z"
              fill="currentColor"
            />
          </svg>
          <span>
            私隱：你嘅答案只會存喺你部裝置，唔會上傳。要俾顧問睇，填完之後按「分享／傳送結果」。
          </span>
        </p>

        {hasSaved && savedInfo ? <p className="landing-saved">{savedInfo}</p> : null}

        <div className="landing-actions" id="introActions">
          {hasSaved ? (
            <>
              <button type="button" className="btn btn-primary btn-lg" data-act="resume" onClick={onResume}>
                繼續旅程
              </button>
              <button type="button" className="btn btn-ghost btn-lg" data-act="restart" onClick={onRestart}>
                重新開始
              </button>
            </>
          ) : (
            <button type="button" className="btn btn-primary btn-lg" data-act="start" onClick={onStart}>
              開始旅程
            </button>
          )}
          <a className="landing-classic" href="classic.html" data-act="classic">
            切換文字版 → classic.html
          </a>
        </div>

        <p className="landing-foot">
          <span className="landing-hint">建議用方向鍵／WASD 或點擊地面移動，亦可直接按「開始回答」。</span>
          <span>
            {CONFIG.brand}　·　{CONFIG.version}
          </span>
        </p>
      </section>
    </div>
  );
}
