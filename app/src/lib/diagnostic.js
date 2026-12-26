// 診斷邏輯：100% 保留自 v1.0 classic.html（只改成 ES module，方便 React 使用）
import {
  STEPS,
  HINTS,
  PERSONAS,
  ANGLES,
  ANGLE_ORDER,
  ANGLE_LABEL,
  LEVELS,
  STATE_INFO,
  CHALLENGE_INFO,
} from "../data/content.js";

export {
  HINTS,
  PERSONAS,
  ANGLES,
  ANGLE_ORDER,
  ANGLE_LABEL,
  LEVELS,
  STATE_INFO,
  CHALLENGE_INFO,
};

export function countAnswered(answers) {
  let n = 0;
  STEPS.forEach(function (st) {
    st.questions.forEach(function (q) {
      const v = answers[q.id];
      if (v !== undefined && v !== "") n++;
    });
  });
  return n;
}

export function shorten(s, n) {
  s = String(s == null ? "" : s).replace(/\s+/g, " ").trim();
  return s.length <= n ? s : s.slice(0, n) + "…";
}

export function reportDate() {
  // 報表 header／PDF 檔名用 YYYY/MM/DD（例：2026/12/18）；日期 parts 以 zh-HK 取。
  try {
    const parts = new Intl.DateTimeFormat("zh-HK", { year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(
      new Date()
    );
    let y = "";
    let m = "";
    let d = "";
    parts.forEach(function (p) {
      if (p.type === "year") y = p.value;
      else if (p.type === "month") m = p.value;
      else if (p.type === "day") d = p.value;
    });
    if (y && m && d) return y + "/" + m + "/" + d;
  } catch (e) {
    /* fallback below */
  }
  const now = new Date();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return now.getFullYear() + "/" + mm + "/" + dd;
}

export function stepList(answers) {
  return STEPS.filter(function (s) {
    return !s.when || s.when(answers);
  });
}

export function optText(qid, v, answers) {
  const p = PERSONAS[answers.persona];
  if (qid === "scope") {
    if (!p) return "";
    for (let i = 0; i < p.scopeQ.opts.length; i++) {
      if (p.scopeQ.opts[i].v === v) return p.scopeQ.opts[i].t;
    }
    return v;
  }
  for (let s = 0; s < STEPS.length; s++) {
    const qs = STEPS[s].questions;
    for (let k = 0; k < qs.length; k++) {
      if (qs[k].id === qid) {
        for (let j = 0; j < qs[k].opts.length; j++) {
          if (qs[k].opts[j].v === v) return qs[k].opts[j].t;
        }
      }
    }
  }
  return v || "";
}

export function qView(q, answers) {
  const p = PERSONAS[answers.persona];
  if (q.id === "scope") {
    if (!p) return null;
    return { id: q.id, type: "radio", required: true, score: false, label: p.scopeQ.label, opts: p.scopeQ.opts };
  }
  if (!p) return q;
  const o = { id: q.id, type: q.type, required: q.required, score: q.score, label: q.label, ph: q.ph, opts: q.opts, rows: q.rows };
  if (q.id === "trade") {
    o.label = p.tradeLabel;
    o.ph = p.tradePh;
  }
  if (q.id === "team") {
    o.label = p.teamLabel;
  }
  return o;
}

export function echoRows(answers) {
  const a = answers;
  const rows = [];
  function row(label, val) {
    rows.push({ label, val: val || "", empty: !val });
  }
  row("你想做成嘅事", a.p1);
  row("點解對你重要", a.p2);
  row("未來 12 個月嘅重點", a.p3 || a.p1);
  row("你而家最卡", a.p4 ? optText("p4", a.p4, a) : "");
  row("呢件事進行到", a.p5 ? optText("p5", a.p5, a) : "");
  row("你最唔想犧牲", a.p6 ? optText("p6", a.p6, a) : "");
  if (a.state && STATE_INFO[a.state]) {
    rows.push({ label: "你嘅目的狀態", val: STATE_INFO[a.state].name + "（" + STATE_INFO[a.state].label + "）", empty: false });
  }
  if (a.p7) row("你最投入嘅一刻", a.p7);
  return rows;
}

export function answerScore(q, v) {
  if (v === undefined || v === null) return 0;
  for (let i = 0; i < q.opts.length; i++) {
    if (q.opts[i].v === v) return q.opts[i].s || 0;
  }
  return 0;
}

export function computeResult(answers) {
  const sc = { G: 0, E: 0, A: 0, R: 0 };
  STEPS.forEach(function (st) {
    if (!(st.id in sc)) return;
    st.questions.forEach(function (q) {
      if (!q.score) return;
      sc[st.id] += answerScore(q, answers[q.id]);
    });
  });
  const total = sc.G + sc.E + sc.A + sc.R;
  const weakest = ANGLE_ORDER.slice().sort(function (a, b) {
    return sc[a] - sc[b];
  })[0];
  const level = total <= 8 ? "L1" : total <= 15 ? "L2" : "L3";
  return { sc, total, weakest, level };
}

export function band(score) {
  return score <= 2 ? "low" : score <= 4 ? "mid" : "high";
}
export function statusLabel(score) {
  return score <= 2 ? "起步" : score <= 4 ? "成形" : "穩固";
}

export function teamText(v) {
  const map = { solo: "得我自己一個", "2-10": "2–10 人", "11-50": "11–50 人", "50+": "50 人以上" };
  return map[v] || v || "";
}

export function summaryText(answers, r) {
  const a = answers;
  const lines = [];
  lines.push("GEAR AI 顧問初步診斷");
  lines.push("日期：" + new Date().toLocaleDateString("zh-HK"));
  if (a.persona && PERSONAS[a.persona]) lines.push("身份：" + PERSONAS[a.persona].label);
  if (a.name) lines.push("稱呼：" + a.name);
  if (a.trade) lines.push("行業／工作：" + a.trade);
  if (a.team) lines.push("團隊：" + teamText(a.team));
  lines.push("");
  lines.push("— 你心底想做嘅事 —");
  if (a.p1) lines.push("你想做成：" + a.p1);
  if (a.p2) lines.push("點解重要：" + a.p2);
  if (a.p3) lines.push("未來 12 個月：" + a.p3);
  if (a.p4) lines.push("最卡：" + optText("p4", a.p4, a));
  if (a.p5) lines.push("進行到：" + optText("p5", a.p5, a));
  if (a.p6) lines.push("最唔想犧牲：" + optText("p6", a.p6, a));
  if (a.p7) lines.push("最投入嘅一刻：" + a.p7);
  if (a.state && STATE_INFO[a.state]) lines.push("目的狀態：" + STATE_INFO[a.state].name + "（" + STATE_INFO[a.state].label + "）");
  if (a.challenge) lines.push("難度：" + optText("challenge", a.challenge, a));
  lines.push("");
  lines.push("G 目標：" + r.sc.G + "/6");
  lines.push("E 架構：" + r.sc.E + "/6");
  lines.push("A 代理：" + r.sc.A + "/6");
  lines.push("R 例行：" + r.sc.R + "/6");
  lines.push("總分：" + r.total + "/24");
  lines.push("建議起點：" + LEVELS[r.level].name + " — " + LEVELS[r.level].headline);
  lines.push("最大缺口：" + ANGLE_LABEL[r.weakest]);
  if (STATE_INFO[a.state]) lines.push("兩星期最細一步：" + STATE_INFO[a.state].action);
  if (CHALLENGE_INFO[a.challenge]) lines.push("難度調整：" + CHALLENGE_INFO[a.challenge]);
  lines.push("");
  lines.push("— 回答紀錄 —");
  STEPS.forEach(function (st) {
    st.questions.forEach(function (q) {
      const v = a[q.id];
      if (v === undefined || v === "") return;
      let t = v;
      let label = q.label;
      if (q.id === "scope") {
        const ss = PERSONAS[a.persona];
        label = ss ? ss.scopeQ.label : label;
        t = optText("scope", v, a);
      } else if (q.type === "radio") {
        t = optText(q.id, v, a);
      }
      lines.push(label + "：" + t);
    });
  });
  return lines.join("\n");
}

export function isAnswerEmpty(v) {
  return v === undefined || v === null || String(v).trim() === "";
}

// 某站嘅必答題係咪全部答完（用嚟決定世界站點有冇亮起、寶石有冇亮）
export function isStationAnswered(station, answers) {
  if (!station) return false;
  if (station.id === "reflect") {
    const why = STEPS[0];
    const now = STEPS[1];
    return isStationAnswered(why, answers) && isStationAnswered(now, answers);
  }
  if (station.id === "founder") return false; // 全部可略，完成狀態由流程位置決定
  return station.questions.every(function (q) {
    const v = qView(q, answers);
    if (!v) return true;
    if (!v.required) return true;
    return !isAnswerEmpty(answers[q.id]);
  });
}

export function isAngleComplete(angleKey, answers) {
  const st = STEPS.find(function (s) {
    return s.id === angleKey;
  });
  if (!st) return false;
  return st.questions.every(function (q) {
    if (!q.score) return true;
    return !isAnswerEmpty(answers[q.id]);
  });
}

// 畀每題搵返原始 step / q（summary / echo 用）
export function findStation(id) {
  return STEPS.find(function (s) {
    return s.id === id;
  });
}
