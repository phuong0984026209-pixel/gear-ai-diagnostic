import { useEffect } from "react";
import { CONFIG } from "../data/content.js";
import {
  ANGLES,
  ANGLE_ORDER,
  ANGLE_LABEL,
  LEVELS,
  STATE_INFO,
  CHALLENGE_INFO,
  PERSONAS,
  computeResult,
  band,
  statusLabel,
  optText,
  shorten,
  reportDate,
  summaryText,
} from "../lib/diagnostic.js";

function Radar({ sc }) {
  const cx = 160;
  const cy = 160;
  const R = 108;
  const axes = [
    { k: "G", ang: -90 },
    { k: "E", ang: 0 },
    { k: "A", ang: 90 },
    { k: "R", ang: 180 },
  ];
  function pt(ang, frac) {
    const r = (ang * Math.PI) / 180;
    return [cx + Math.cos(r) * R * frac, cy + Math.sin(r) * R * frac];
  }
  const grids = [];
  for (let n = 1; n <= 6; n++) {
    const f = n / 6;
    grids.push(
      axes
        .map(function (a) {
          const p = pt(a.ang, f);
          return p[0].toFixed(1) + "," + p[1].toFixed(1);
        })
        .join(" ")
    );
  }
  const dataPts = axes
    .map(function (a) {
      const p = pt(a.ang, sc[a.k] / 6);
      return p[0].toFixed(1) + "," + p[1].toFixed(1);
    })
    .join(" ");
  return (
    <svg className="radar" viewBox="0 0 320 320" role="img" aria-label="四角度雷達圖" data-testid="radar-svg">
      {grids.map(function (pts, i) {
        return <polygon key={"g" + i} points={pts} fill="none" stroke="#e4dccb" strokeWidth="1" />;
      })}
      {axes.map(function (a) {
        const p = pt(a.ang, 1);
        return (
          <line
            key={"l" + a.k}
            x1={cx}
            y1={cy}
            x2={p[0].toFixed(1)}
            y2={p[1].toFixed(1)}
            stroke="#ddd4c2"
            strokeWidth="1"
          />
        );
      })}
      <polygon
        points={dataPts}
        fill="rgba(14,92,79,.16)"
        stroke="#0e5c4f"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      {axes.map(function (a) {
        const p = pt(a.ang, sc[a.k] / 6);
        return <circle key={"c" + a.k} cx={p[0].toFixed(1)} cy={p[1].toFixed(1)} r="4.5" fill="#0e5c4f" />;
      })}
      <text x="160" y="26" textAnchor="middle" className="radar-lbl">
        G {sc.G}/6
      </text>
      <text x="302" y="165" textAnchor="end" className="radar-lbl">
        E {sc.E}/6
      </text>
      <text x="160" y="304" textAnchor="middle" className="radar-lbl">
        A {sc.A}/6
      </text>
      <text x="18" y="165" textAnchor="start" className="radar-lbl">
        R {sc.R}/6
      </text>
    </svg>
  );
}

function statusChip(score) {
  const b = band(score);
  return <span className={"chip " + b}>{statusLabel(score)}</span>;
}

function fallbackCopy(text, cb) {
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
    } catch (e) {
      /* ignore */
    }
    document.body.removeChild(ta);
  } catch (e) {
    /* ignore */
  }
  if (cb) cb();
}

export default function Report({ answers, onEdit, onRestart, onToast }) {
  const r = computeResult(answers);
  const lvl = LEVELS[r.level];
  const a = answers;
  const focusGoal = shorten(a.p3 || a.p1 || "", 30);
  const si = STATE_INFO[a.state];
  const ci = CHALLENGE_INFO[a.challenge];
  const persona = PERSONAS[a.persona];
  const dateStr = reportDate();
  const summary = summaryText(a, r);

  const waHref = CONFIG.whatsapp
    ? "https://wa.me/" + encodeURIComponent(CONFIG.whatsapp) + "?text=" + encodeURIComponent(summary)
    : null;
  const mailSubject = "GEAR AI 顧問初步診斷報告" + (a.name ? "｜" + a.name : "");
  const mailHref = CONFIG.email
    ? "mailto:" + CONFIG.email + "?subject=" + encodeURIComponent(mailSubject) + "&body=" + encodeURIComponent(summary)
    : null;

  useEffect(
    function () {
      try {
        document.title = "GEAR AI 顧問診斷報告" + (a.name ? "｜" + a.name : "") + "｜" + dateStr;
      } catch (e) {
        /* ignore */
      }
      try {
        window.scrollTo(0, 0);
      } catch (e) {
        /* ignore */
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    },
    [a.name]
  );

  function copyWithToast(text, msg) {
    const m = msg || "已複製診斷結果";
    function done() {
      onToast(m);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () {
        fallbackCopy(text, done);
      });
    } else {
      fallbackCopy(text, done);
    }
  }

  function shareSummary() {
    const text = summaryText(a, r);
    if (navigator.share) {
      navigator.share({ title: "GEAR AI 顧問初步診斷報告", text: text }).catch(function (err) {
        if (err && err.name === "AbortError") return;
        copyWithToast(text, "已複製結果摘要，可以貼上傳送");
      });
    } else {
      copyWithToast(text, "已複製結果摘要，可以貼上傳送");
    }
  }

  const metaParts = [];
  if (a.p4) metaParts.push("最卡：" + optText("p4", a.p4, a));
  if (a.p5) metaParts.push("進行到：" + optText("p5", a.p5, a));
  if (a.p6) metaParts.push("最唔想犧牲：" + optText("p6", a.p6, a));

  return (
    <div className="report-screen" data-screen="report" data-testid="report-screen">
      <div className="report-topbar no-print">
        <span className="report-topbar-brand">{CONFIG.brand}</span>
        <span className="report-topbar-right">
          <span className="report-topbar-tag">初步診斷報告</span>
          <a href="classic.html">切換文字版</a>
        </span>
      </div>

      <main className="report-main">
        <section className="report-card card" data-testid="report-card">
          <div className="kicker">GEAR · AI 顧問初步診斷</div>
          <span className="badge">{lvl.name}</span>
          <h2>{lvl.headline}</h2>
          <div className="only-print print-head">
            <b>GEAR AI 顧問初步診斷報告</b>
            <span>
              {a.name || ""}
              　{dateStr}
            </span>
          </div>
          {a.name ? (
            <p className="lead">{a.name}，以下係圍繞你心底想做嘅事嘅初步診斷。</p>
          ) : (
            <p className="lead">以下係圍繞你心底想做嘅事嘅初步診斷。</p>
          )}

          {/* 1. purpose panel first */}
          {a.p1 || a.p2 ? (
            <div className="panel purpose" data-panel="purpose">
              <h3>你心底想做嘅事</h3>
              {a.p1 ? (
                <p>
                  <b>你想做成：</b>
                  {a.p1}
                </p>
              ) : null}
              {a.p2 ? (
                <p>
                  <b>點解重要：</b>
                  {a.p2}
                </p>
              ) : null}
              {a.p3 ? (
                <p>
                  <b>未來 12 個月嘅重點：</b>
                  {a.p3}
                </p>
              ) : null}
              {metaParts.length ? (
                <p>
                  <b>現況：</b>
                  {metaParts.join("　·　")}
                </p>
              ) : null}
              {a.p7 ? (
                <p>
                  <b>你最投入嘅一刻：</b>
                  {a.p7}
                </p>
              ) : null}
            </div>
          ) : null}

          {si ? (
            <div className="panel" data-panel="state">
              <h3>
                你嘅目的狀態：{si.name}（{si.label}）
              </h3>
              <p>{si.desc}</p>
              <p>
                <b>建議：</b>
                {si.action}
              </p>
            </div>
          ) : null}

          {/* 2. radar + scores */}
          <div className="result-top">
            <Radar sc={r.sc} />
            <div className="score-rows">
              {ANGLE_ORDER.map(function (k) {
                const ang = ANGLES[k];
                const score = r.sc[k];
                return (
                  <div className="srow" key={k}>
                    <span className="letter">{ang.letter}</span>
                    <span className="nm">
                      {ang.name}
                      <small>{ang.en}</small>
                    </span>
                    <span className="sc">
                      {score}/6
                      {statusChip(score)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
          <p className="total-line" data-testid="total-line">
            總分 <b>{r.total} / 24</b>　·　最大缺口：<b>{ANGLE_LABEL[r.weakest]}</b>
          </p>

          {/* 3. persona lens */}
          {persona ? (
            <div className="panel" data-panel="persona">
              <h3>以你「{persona.label}」嚟講</h3>
              <p>{persona.lens}</p>
              {a.scope ? (
                <p>
                  <b>你想由呢度入手：</b>
                  {optText("scope", a.scope, a)}
                </p>
              ) : null}
            </div>
          ) : null}

          {/* 4. gap */}
          <div className="panel focus" data-panel="gap">
            <h3>最大缺口：{ANGLE_LABEL[r.weakest]}</h3>
            <p>{ANGLES[r.weakest].diag[band(r.sc[r.weakest])]}</p>
            <p>
              <b>建議下一步：</b>
              {ANGLES[r.weakest].fix}
            </p>
          </div>

          {/* 5. starting point, anchored to purpose */}
          <div className="panel" data-panel="starting-point">
            <h3>
              為咗「{focusGoal || "你心底想做嘅事"}」：建議起點 {lvl.name} — {lvl.headline}
            </h3>
            <p>{lvl.desc}</p>
            <ul>
              {lvl.steps.map(function (s, i) {
                return <li key={i}>{s}</li>;
              })}
            </ul>
          </div>

          <div className="panel" data-panel="two-weeks">
            <h3>兩星期最細一步</h3>
            <p>
              <b>目標：</b>
              {shorten(a.p3 || a.p1 || "你心底想做嘅事", 40)}
            </p>
            {si ? <p>{si.action}</p> : null}
            {ci ? <p>{ci}</p> : null}
            <p>
              <b>兩星期後：</b>帶住你做出嚟嘅成品（或者你試過嘅結果），再返嚟睇下一步。
            </p>
          </div>

          {/* 6. four angles */}
          <div className="panel" data-panel="angles">
            <h3>四角度診斷</h3>
            <div className="diag-list">
              {ANGLE_ORDER.map(function (k) {
                const ang = ANGLES[k];
                const score = r.sc[k];
                return (
                  <div className="item" key={k}>
                    <b>
                      {ang.letter} · {ang.name}（{score}/6 · {statusLabel(score)}）
                    </b>
                    <p>{ang.diag[band(score)]}</p>
                  </div>
                );
              })}
            </div>
          </div>

          {a.f1 || a.f2 || a.f3 ? (
            <div className="panel" data-panel="founder">
              <h3>創業者加問：品牌／內容／產品</h3>
              {a.f1 ? (
                <p>
                  <b>品牌（點解揀你）：</b>
                  {a.f1}
                </p>
              ) : null}
              {a.f2 ? (
                <p>
                  <b>內容（邊個認識你）：</b>
                  {a.f2}
                </p>
              ) : null}
              {a.f3 ? (
                <p>
                  <b>產品（你做咩）：</b>
                  {a.f3}
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="panel cta-panel" data-panel="cta">
            <h3>下一步：想我幫你手？</h3>
            <p>將呢份報告傳送俾我（{CONFIG.consultantName}），我會睇完再同你傾：你而家最值得開始嘅一步係咩。</p>
            <div className="actions no-print">
              <button type="button" className="btn" data-act="share" onClick={shareSummary}>
                分享／傳送結果
              </button>
              {CONFIG.whatsapp ? (
                <a className="btn ghost" id="waLink" data-act="whatsapp" href={waHref} target="_blank" rel="noopener">
                  WhatsApp 傳送
                </a>
              ) : null}
              {CONFIG.email ? (
                <a className="btn ghost" id="mailLink" data-act="email" href={mailHref} target="_blank" rel="noopener">
                  Email 傳送
                </a>
              ) : null}
              {CONFIG.bookingUrl ? (
                <a className="btn ghost" data-act="booking" href={CONFIG.bookingUrl} target="_blank" rel="noopener noreferrer">
                  了解 GEAR 課程
                </a>
              ) : null}
            </div>
            <p className="note-small">你嘅答案而家只存喺你部裝置；按上面嘅掣先會交俾顧問。</p>
          </div>

          <div className="actions no-print report-actions">
            <button
              type="button"
              className="btn"
              data-act="copy"
              onClick={function () {
                copyWithToast(summary, "已複製診斷結果");
              }}
            >
              複製結果摘要
            </button>
            <button
              type="button"
              className="btn ghost"
              data-act="print"
              onClick={function () {
                try {
                  window.print();
                } catch (e) {
                  /* ignore */
                }
              }}
            >
              列印／存 PDF
            </button>
            <button type="button" className="btn ghost" data-act="edit" onClick={onEdit}>
              修改答案
            </button>
            <button type="button" className="btn ghost" data-act="restart" onClick={onRestart}>
              重新填寫
            </button>
          </div>

          <p className="footnote">
            呢份係初步診斷，唔係最終建議。正式方向要對住你嘅真實案例再傾。
            <br />
            {CONFIG.consultantName}｜{CONFIG.consultantTitle}　·　{CONFIG.brand}　·　{CONFIG.version}
          </p>
        </section>
      </main>
    </div>
  );
}
