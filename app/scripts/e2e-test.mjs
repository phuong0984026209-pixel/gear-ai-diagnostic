// 端到端驗收測試：headless Chrome + CDP（零額外 dependency）
// 用法：cd app && npm run test:e2e
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launchChrome, sleep } from "./cdp.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.resolve(__dirname, "..");
const repoRoot = path.resolve(appDir, "..");
const indexUrl = "file://" + path.join(repoRoot, "index.html");
const shotsDir = path.join(repoRoot, "screenshots");

const results = [];
let currentSection = "";
function section(name) {
  currentSection = name;
  console.log("\n=== " + name + " ===");
}
function check(name, cond, detail) {
  const ok = !!cond;
  results.push({ section: currentSection, name, ok, detail: detail || "" });
  console.log((ok ? "  PASS " : "  FAIL ") + name + (ok || !detail ? "" : " — " + detail));
  if (!ok) throw new Error("FAIL: " + name + (detail ? " — " + detail : ""));
}
function checkContains(name, haystack, needle) {
  const s = String(haystack || "");
  check(name, s.indexOf(needle) !== -1, "missing: " + needle + " in: " + s.slice(0, 160));
}
function checkNotContains(name, haystack, needle) {
  const s = String(haystack || "");
  check(name, s.indexOf(needle) === -1, "unexpected: " + needle);
}

const EMPLOYEE = {
  p1: "開一間自己話事嘅設計工作室",
  p2: "想有返時間陪家人，亦想證明自己嘅方法得",
  p3: "一年內接到 5 個長期客戶",
  p4: "time",
  p5: "started",
  p6: "family",
  state: "moratorium",
  challenge: "hard",
  p7: "同第一個客人傾完，佢話終於有人明佢想要咩",
  g1: "2",
  g2: "2",
  g3: "2",
  g3_what: "寫提案初稿",
  e1: "1",
  e2: "2",
  e2_what: "提案冇寫清邊個有權批，我一定退回",
  e3: "1",
  a1: "1",
  a2: "2",
  a3: "1",
  r1: "2",
  r2: "1",
  r3: "2",
  persona: "employee",
  scope: "self",
  name: "陳大文",
  trade: "設計",
  team: "2-10",
  c2: "兩星期內",
  c3: "WhatsApp 91234567",
};

const FOUNDER = {
  p1: "做一個自己品牌",
  p2: "想證明自己嘅方法得",
  p3: "推出第一件產品",
  p4: "direction",
  p5: "thinking",
  p6: "autonomy",
  state: "achievement",
  challenge: "fit",
  g1: "1",
  g2: "1",
  g3: "1",
  e1: "2",
  e2: "2",
  e3: "2",
  a1: "2",
  a2: "2",
  a3: "2",
  r1: "1",
  r2: "1",
  r3: "1",
  persona: "founder",
  scope: "delivery",
  name: "阿創業",
  trade: "設計工作室",
  team: "2-10",
  c2: "一個月內",
  f1: "我幫自己搞掂過報價同接案流程",
  f2: "剛開始接案嘅設計師",
  f3: "一份接案報價檢查表",
};

const STATION_QUESTION_IDS = {
  why: ["p1", "p2", "p3"],
  now: ["p4", "p5", "p6", "state", "challenge", "p7"],
  G: ["g1", "g2", "g3", "g3_what"],
  E: ["e1", "e2", "e2_what", "e3"],
  A: ["a1", "a2", "a3"],
  R: ["r1", "r2", "r3"],
  bg: ["persona", "scope", "name", "trade", "team", "c2", "c3"],
  founder: ["f1", "f2", "f3"],
};

function qType(qid) {
  return ["p1", "p2", "p3", "p7", "g3_what", "e2_what", "name", "trade", "c3", "f1", "f2", "f3"].indexOf(qid) >= 0
    ? qid === "p1" || qid === "p2" || qid === "p3" || qid === "p7" || qid === "f1" || qid === "f2" || qid === "f3"
      ? "textarea"
      : "text"
    : "radio";
}

async function waitCardStation(client, stationId, timeout = 9000) {
  await client.waitFor(
    `(() => { const c = document.querySelector('.dialogue-card'); return c && c.dataset.station === ${JSON.stringify(stationId)}; })()`,
    { timeout, label: "card station " + stationId }
  );
  await sleep(120);
}

async function waitNoCard(client) {
  await client.waitFor(`document.querySelector('.dialogue-card') === null`, { timeout: 4000, label: "card closed" });
}

async function waitReport(client, timeout = 6000) {
  await client.waitFor(`document.querySelector('[data-testid="report-screen"]') !== null`, {
    timeout,
    label: "report screen",
  });
  await sleep(150);
}

async function answerCurrentQuestion(client, qid, value) {
  await client.waitFor(`document.querySelector('[data-q="${qid}"]') !== null`, {
    timeout: 6000,
    label: "question shown: " + qid,
  });
  const type = qType(qid);
  if (type === "radio") {
    if (value !== undefined) {
      await client.click(`button.opt[data-q="${qid}"][data-value="${value}"]`);
    }
  } else if (value !== undefined) {
    await client.typeInto(`[data-q="${qid}"]`, value);
  }
}

async function fillStation(client, stationId, answers, { skip = {} } = {}) {
  const qids = STATION_QUESTION_IDS[stationId];
  for (let i = 0; i < qids.length; i++) {
    const qid = qids[i];
    const isLast = i === qids.length - 1;
    if (!skip[qid]) {
      await answerCurrentQuestion(client, qid, answers[qid]);
    } else {
      await client.waitFor(`document.querySelector('[data-q="${qid}"]') !== null`, {
        timeout: 6000,
        label: "question shown (skip): " + qid,
      });
    }
    if (!isLast) {
      await client.click('[data-act="next-question"]');
      await sleep(100);
    } else {
      const btn = await client.evaluate(
        `(() => { const b = document.querySelector('[data-act="finish-station"]'); return b ? b.textContent.trim() : null; })()`
      );
      check(stationId + " 最後一題按鈕係「完成此站」", btn === "完成此站", String(btn));
      await client.click('[data-act="finish-station"]');
    }
  }
}

async function waitLanding(client) {
  await client.waitFor(`document.querySelector('.landing') !== null`, { timeout: 8000, label: "landing" });
  await sleep(150);
}

async function startFreshFromLanding(client) {
  await waitLanding(client);
  await client.click('.landing-actions [data-act="start"]');
  await waitCardStation(client, "why");
}

async function waitHudProgress(client, text, timeout = 5000) {
  await client.waitFor(
    `(() => { const el = document.querySelector('[data-testid="hud-progress"]'); return el && el.textContent.indexOf(${JSON.stringify(text)}) >= 0; })()`,
    { timeout, label: "hud " + text }
  );
}

async function checkNoOverflow(client) {
  const v = await client.evaluate(
    `({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, iw: window.innerWidth, sh: document.documentElement.scrollHeight, ih: window.innerHeight })`
  );
  return v;
}

function decodeQueryParam(href, name) {
  const q = href.split("?")[1] || "";
  const parts = q.split("&");
  for (const p of parts) {
    const idx = p.indexOf("=");
    if (p.slice(0, idx) === name) return decodeURIComponent(p.slice(idx + 1));
  }
  return "";
}

async function checkCleanConsole(client, label) {
  check(label + "：console 無 error", client.consoleErrors.length === 0, JSON.stringify(client.consoleErrors));
  check(label + "：無 uncaught exception", client.exceptions.length === 0, JSON.stringify(client.exceptions));
  const external = client.requests.filter((u) => /^https?:\/\//i.test(u));
  check(label + "：Network 無外部 http(s) 請求", external.length === 0, JSON.stringify(external));
}

async function reportTexts(client) {
  return client.evaluate(`(() => {
    const q = (s) => document.querySelector(s);
    const qa = (s) => [...document.querySelectorAll(s)];
    const radar = q('[data-testid="radar-svg"]');
    return {
      title: document.title,
      badge: q('.report-card .badge')?.textContent,
      h2: q('.report-card h2')?.textContent,
      lead: q('.report-card .lead')?.textContent,
      purpose: q('[data-panel="purpose"]')?.textContent || '',
      state: q('[data-panel="state"]')?.textContent || '',
      radar: radar ? { w: radar.getBoundingClientRect().width, labels: qa('.radar-lbl').map(x => x.textContent) } : null,
      srows: qa('.srow').map(x => x.textContent.replace(/\\s+/g, ' ').trim()),
      total: q('[data-testid="total-line"]')?.textContent,
      persona: q('[data-panel="persona"]')?.textContent || '',
      gap: q('[data-panel="gap"]')?.textContent || '',
      starting: q('[data-panel="starting-point"]')?.textContent || '',
      startingH3: q('[data-panel="starting-point"] h3')?.textContent || '',
      twoWeeks: q('[data-panel="two-weeks"]')?.textContent || '',
      angles: q('[data-panel="angles"]')?.textContent || '',
      founder: q('[data-panel="founder"]')?.textContent || null,
      cta: q('[data-panel="cta"]')?.textContent || '',
      waHref: q('#waLink')?.getAttribute('href') || '',
      mailHref: q('#mailLink')?.getAttribute('href') || '',
      bookingHref: q('[data-act="booking"]')?.getAttribute('href') || '',
      actions: qa('.report-card [data-act]').map(x => x.getAttribute('data-act')),
      shareText: qa('.report-card [data-act]').map(x => x.textContent.trim()),
      printHead: q('.print-head')?.textContent || '',
      footnote: q('.report-card .footnote')?.textContent || '',
      allText: q('.report-card')?.textContent || '',
      printDisplay: (() => { const el = q('.print-head'); return el ? getComputedStyle(el).display : null; })(),
    };
  })()`);
}

/* ======================================================================== */

async function testDesktopEmployee() {
  const b = await launchChrome({ width: 1440, height: 900 });
  const c = b.client;
  try {
    section("Desktop 1440×900：Landing");
    await c.navigate(indexUrl);
    await sleep(1600);
    const landing = await c.evaluate(`(() => ({
      title: document.querySelector('.landing-title')?.textContent,
      sub: document.querySelector('.landing-sub')?.textContent,
      chips: [...document.querySelectorAll('.angle-chip')].map(x => x.textContent.replace(/\\s+/g,' ').trim()),
      privacy: document.querySelector('.landing-privacy')?.textContent,
      buttons: [...document.querySelectorAll('.landing-actions button, .landing-actions a')].map(x => ({ text: x.textContent.trim(), act: x.getAttribute('data-act'), href: x.getAttribute('href') })),
      canvas: !!document.querySelector('.game-canvas canvas'),
      sceneMode: window.__GEAR_GAME__ ? window.__GEAR_GAME__.getMode() : null,
    }))()`);
    checkContains("Landing 大標題", landing.title, "先諗清楚你心底想做嘅事，再諗 AI 點幫你。");
    checkContains("Landing 副文（流程＋時間）", landing.sub, "先整理目的");
    checkContains("Landing 副文（約 8–10 分鐘、8 站）", landing.sub, "約 8–10 分鐘、8 站（創業加問 1 站）");
    check("Landing 四角度 chips 有 4 個", landing.chips.length === 4, JSON.stringify(landing.chips));
    ["G · 目標", "E · 架構", "A · 代理", "R · 例行"].forEach((t, i) => checkContains("chip " + t, landing.chips[i], t));
    checkContains("Landing 私隱聲明", landing.privacy, "私隱");
    checkContains("Landing 私隱（只存裝置）", landing.privacy, "只會存喺你部裝置");
    checkContains("Landing 私隱（唔會上傳）", landing.privacy, "唔會上傳");
    const startBtn = landing.buttons.find((x) => x.act === "start");
    check("Landing 有「開始旅程」", startBtn && startBtn.text === "開始旅程", JSON.stringify(landing.buttons));
    const classicLink = landing.buttons.find((x) => x.act === "classic");
    check("Landing 有 classic.html 連結", classicLink && /classic\.html$/.test(classicLink.href || ""), JSON.stringify(classicLink));
    check("Phaser canvas 已建立", landing.canvas);
    check("Phaser scene 處於 landing mode", landing.sceneMode === "landing", String(landing.sceneMode));
    const ov1 = await checkNoOverflow(c);
    check("Landing 無橫向溢出", ov1.sw <= ov1.iw + 1, JSON.stringify(ov1));
    await c.screenshot(path.join(shotsDir, "landing-desktop-1440x900.png"));

    section("Desktop：開始旅程 + Station 1 why + 必答檢查 + AI 說明");
    await c.click('.landing-actions [data-act="start"]');
    await waitCardStation(c, "why");
    await waitHudProgress(c, "第 1 / 8 站");
    check("HUD 寶石槽 4 粒未亮", (await c.evaluate(`[...document.querySelectorAll('.gem-slot')].filter(x => x.dataset.on === '0').length`)) === 4);
    // 必答未答被擋
    await c.click('[data-act="next-question"]');
    await sleep(250);
    const errMsg = await c.evaluate(`document.querySelector('[data-testid="error-msg"]')?.textContent`);
    check("必答未答有錯誤提示", errMsg === "請先填寫呢題。", String(errMsg));
    check("必答未答仍停在第 1 題", (await c.evaluate(`document.querySelector('.q-count')?.textContent`)) === "第 1 / 3 題");
    check("錯誤時有 .err 樣式", await c.evaluate(`!!document.querySelector('.q-wrap.err')`));
    // AI 說明
    check("AI 說明預設收起", (await c.evaluate(`!!document.querySelector('[data-testid="hint-box"]')`)) === false);
    await c.click('[data-act="toggle-hints"]');
    await sleep(150);
    const hintTxt = await c.evaluate(`document.querySelector('[data-testid="hint-box"]')?.textContent`);
    checkContains("AI 說明展開顯示原 HINTS.p1", hintTxt, "唔使諗「做唔做到」住，亦唔使同工作有關");
    await c.click('[data-act="toggle-hints"]');
    await sleep(100);
    check("AI 說明可收起", (await c.evaluate(`!!document.querySelector('[data-testid="hint-box"]')`)) === false);

    // 填 why
    await fillStation(c, "why", EMPLOYEE);
    // 自動行去 now
    await waitCardStation(c, "now");
    await waitHudProgress(c, "第 2 / 8 站");
    const nearNow = await c.evaluate(`(() => { const p = window.__GEAR_GAME__.getPlayer(); const d = Math.hypot(p.x - 640, p.y - 978); return { p, d }; })()`);
    check("答完 why 角色自動行到 now 站附近", nearNow.d < 100, JSON.stringify(nearNow));
    await sleep(550);
    await c.screenshot(path.join(shotsDir, "journey-card-desktop-1440x900.png"));

    section("Desktop：now 站必答（單選）+ reload 續玩");
    // 單選必答
    await c.waitFor(`document.querySelector('[data-q="p4"]') !== null`, { label: "p4 shown" });
    await c.click('[data-act="next-question"]');
    await sleep(200);
    check(
      "單選必答未答錯誤訊息",
      (await c.evaluate(`document.querySelector('[data-testid="error-msg"]')?.textContent`)) === "請先揀一個答案。"
    );
    // 答 p4，進入 p5
    await c.click('button.opt[data-q="p4"][data-value="time"]');
    await c.click('[data-act="next-question"]');
    await sleep(150);
    await c.waitFor(`document.querySelector('[data-q="p5"]') !== null`, { label: "p5 shown" });
    // reload 測試
    await c.send("Page.reload");
    await sleep(1500);
    await waitLanding(c);
    const reloadBtns = await c.evaluate(`[...document.querySelectorAll('.landing-actions button')].map(x => x.textContent.trim())`);
    check("Reload 後 landing 有「繼續旅程」", reloadBtns.indexOf("繼續旅程") >= 0, JSON.stringify(reloadBtns));
    check("Reload 後 landing 有「重新開始」", reloadBtns.indexOf("重新開始") >= 0, JSON.stringify(reloadBtns));
    const savedInfo = await c.evaluate(`document.querySelector('.landing-saved')?.textContent || ''`);
    checkContains("Reload 後顯示上次進度（第 2 站）", savedInfo, "第 2 / 8 站");
    await c.click('.landing-actions [data-act="resume"]');
    await waitCardStation(c, "now");
    await waitHudProgress(c, "第 2 / 8 站");
    check(
      "Reload 續玩返原本站／原本題（p5，第 2 / 6 題）",
      (await c.evaluate(`document.querySelector('.q-count')?.textContent`)) === "第 2 / 6 題"
    );
    await c.click('[data-act="prev-question"]');
    await sleep(150);
    const prevSel = await c.evaluate(`document.querySelector('button.opt.sel[data-q="p4"]')?.dataset.value || null`);
    check("Reload 後 p4 答案仍在（time）", prevSel === "time", String(prevSel));

    section("Desktop：now → reflect");
    await fillStation(c, "now", EMPLOYEE);
    await waitNoCard(c);
    // 用「前往下一站」按鈕打開 reflect（按鈕路徑）
    await c.waitFor(`document.querySelector('[data-act="goto-station"]') !== null`, { label: "goto-station button" });
    const gotoLabel = await c.evaluate(`document.querySelector('[data-act="goto-station"]')?.textContent.trim()`);
    checkContains("HUD 按鈕文字係「前往下一站」", gotoLabel, "前往下一站");
    await c.click('[data-act="goto-station"]');
    await waitCardStation(c, "reflect");
    await waitHudProgress(c, "第 3 / 8 站");
    check("答完 now 後 now 站亮起（visited）", await c.evaluate(`window.__GEAR_GAME__.scene.visited.has('now')`));
    const echo = await c.evaluate(`document.querySelector('[data-testid="echo-list"]')?.textContent || ''`);
    [
      "你想做成嘅事",
      EMPLOYEE.p1,
      "點解對你重要",
      EMPLOYEE.p2,
      "未來 12 個月嘅重點",
      EMPLOYEE.p3,
      "你而家最卡",
      "唔夠時間",
      "呢件事進行到",
      "已經開始",
      "你最唔想犧牲",
      "家庭時間",
      "你嘅目的狀態",
      "延緩（探索緊、未承諾）",
      "你最投入嘅一刻",
      EMPLOYEE.p7,
    ].forEach((t) => checkContains("Echo 顯示：" + t.slice(0, 16), echo, t));
    check("Echo 頁有「係，繼續」", (await c.evaluate(`!!document.querySelector('[data-act="echo-continue"]')`)) === true);
    await c.click('[data-act="echo-continue"]');

    section("Desktop：G / E / A / R 四角度塔");
    await waitCardStation(c, "G");
    await waitHudProgress(c, "第 4 / 8 站");
    await fillStation(c, "G", EMPLOYEE);
    await waitCardStation(c, "E");
    await waitHudProgress(c, "第 5 / 8 站");
    check("完成 G 後 G 寶石亮起", (await c.evaluate(`document.querySelector('.gem-slot[data-gem="G"]')?.dataset.on`)) === "1");
    check("G/E/A/R 尚未全部完成時 R 未亮", (await c.evaluate(`document.querySelector('.gem-slot[data-gem="R"]')?.dataset.on`)) === "0");
    await fillStation(c, "E", EMPLOYEE);
    await waitCardStation(c, "A");
    await waitHudProgress(c, "第 6 / 8 站");
    check("完成 E 後 E 寶石亮起", (await c.evaluate(`document.querySelector('.gem-slot[data-gem="E"]')?.dataset.on`)) === "1");
    await fillStation(c, "A", EMPLOYEE);
    await waitCardStation(c, "R");
    await waitHudProgress(c, "第 7 / 8 站");
    check("完成 A 後 A 寶石亮起", (await c.evaluate(`document.querySelector('.gem-slot[data-gem="A"]')?.dataset.on`)) === "1");
    await answerCurrentQuestion(c, "r1", EMPLOYEE.r1);
    await c.click('[data-act="next-question"]');
    await sleep(100);
    await answerCurrentQuestion(c, "r2", EMPLOYEE.r2);
    await c.click('[data-act="next-question"]');
    await sleep(100);
    await answerCurrentQuestion(c, "r3", EMPLOYEE.r3);
    await c.click('[data-act="finish-station"]');
    await waitCardStation(c, "bg");
    await waitHudProgress(c, "第 8 / 8 站");
    check("完成 R 後 R 寶石亮起", (await c.evaluate(`document.querySelector('.gem-slot[data-gem="R"]')?.dataset.on`)) === "1");
    check("四粒寶石全亮", (await c.evaluate(`[...document.querySelectorAll('.gem-slot')].every(x => x.dataset.on === '1')`)) === true);

    section("Desktop：bg 身份之門（employee 動態題）");
    const bgStep = await c.evaluate(`(() => ({
      personaOpts: [...document.querySelectorAll('button.opt[data-q="persona"]')].map(x => ({ v: x.dataset.value, t: x.querySelector('.opt-txt').textContent })),
    }))()`);
    check("persona 有 3 個選項", bgStep.personaOpts.length === 3, JSON.stringify(bgStep.personaOpts));
    await c.click('button.opt[data-q="persona"][data-value="employee"]');
    await c.click('[data-act="next-question"]');
    await sleep(150);
    const scopeQ = await c.evaluate(`(() => ({
      label: document.querySelector('.q-label')?.textContent,
      opts: [...document.querySelectorAll('button.opt[data-q="scope"]')].map(x => x.querySelector('.opt-txt').textContent),
    }))()`);
    check("scope 題目跟 employee PERSONAS.scopeQ", scopeQ.label === "你嘅 AI 系統係為自己用，定係要同公司／同事夾？", scopeQ.label);
    check("scope 選項 3 個", scopeQ.opts.length === 3, JSON.stringify(scopeQ.opts));
    await c.click('button.opt[data-q="scope"][data-value="self"]');
    await c.click('[data-act="next-question"]');
    await sleep(100);
    await c.typeInto('[data-q="name"]', EMPLOYEE.name);
    await c.click('[data-act="next-question"]');
    await sleep(100);
    const tradeQ = await c.evaluate(`(() => ({
      label: document.querySelector('.q-label')?.textContent,
      ph: document.querySelector('[data-q="trade"]')?.getAttribute('placeholder'),
    }))()`);
    check("trade label 跟 employee", tradeQ.label === "你嘅工作或部門？", tradeQ.label);
    check("trade placeholder 跟 employee", tradeQ.ph === "例：市場部、會計、設計、教育", String(tradeQ.ph));
    await c.typeInto('[data-q="trade"]', EMPLOYEE.trade);
    await c.click('[data-act="next-question"]');
    await sleep(100);
    const teamLabel = await c.evaluate(`document.querySelector('.q-label')?.textContent`);
    check("team label 跟 employee", teamLabel === "你而家嘅團隊／部門有幾多人？", teamLabel);
    await c.click('button.opt[data-q="team"][data-value="2-10"]');
    await c.click('[data-act="next-question"]');
    await sleep(100);
    await c.click('button.opt[data-q="c2"][data-value="兩星期內"]');
    await c.click('[data-act="next-question"]');
    await sleep(100);
    await c.typeInto('[data-q="c3"]', EMPLOYEE.c3);
    await c.click('[data-act="finish-station"]');
    await waitReport(c);

    section("Desktop：報告（employee / 分數 19 / L3）");
    const rep = await reportTexts(c);
    check("報告標題 badge = L3 · 落地陪跑", rep.badge === "L3 · 落地陪跑", String(rep.badge));
    check("報告 h2 = 跑通一次真工作", rep.h2 === "跑通一次真工作", String(rep.h2));
    checkContains("報告 lead 有稱呼", rep.lead, "陳大文，以下係圍繞你心底想做嘅事嘅初步診斷。");
    checkContains("目的 panel：你想做成", rep.purpose, "你想做成：" + EMPLOYEE.p1);
    checkContains("目的 panel：點解重要", rep.purpose, "點解重要：" + EMPLOYEE.p2);
    checkContains("目的 panel：12 個月重點", rep.purpose, "未來 12 個月嘅重點：" + EMPLOYEE.p3);
    checkContains("目的 panel：現況 meta", rep.purpose, "現況：最卡：唔夠時間　·　進行到：已經開始　·　最唔想犧牲：家庭時間");
    checkContains("目的 panel：最投入一刻", rep.purpose, "你最投入嘅一刻：" + EMPLOYEE.p7);
    checkContains("目的狀態 panel 標題", rep.state, "你嘅目的狀態：延緩（探索緊、未承諾）");
    checkContains("目的狀態 desc", rep.state, "你一直學、一直睇，但未揀定或者未做出成品");
    checkContains("目的狀態 action", rep.state, "停止再睇新課程、新工具兩星期");
    check("雷達圖 SVG 存在且可見", rep.radar && rep.radar.w > 100, JSON.stringify(rep.radar));
    check("雷達圖 4 個軸標籤分數正確", JSON.stringify(rep.radar.labels) === JSON.stringify(["G 6/6", "E 4/6", "A 4/6", "R 5/6"]), JSON.stringify(rep.radar.labels));
    check("四行分數列", rep.srows.length === 4, JSON.stringify(rep.srows));
    checkContains("分數列 G", rep.srows[0], "G目標Growth & Goal Alignment6/6穩固");
    checkContains("分數列 E", rep.srows[1], "E架構Engineering & Architecture4/6成形");
    checkContains("分數列 A", rep.srows[2], "A代理Alignment & Agency4/6成形");
    checkContains("分數列 R", rep.srows[3], "R例行Routine & Orchestration5/6穩固");
    checkContains("總分 19 / 24", rep.total, "總分 19 / 24");
    checkContains("最大缺口：架構（E）", rep.total, "最大缺口：架構（E）");
    checkContains("身份透鏡 heading", rep.persona, "以你「打工（受僱）」嚟講");
    checkContains("身份透鏡 lens", rep.persona, "你唔使等公司批准先開始");
    checkContains("身份透鏡 scope", rep.persona, "你想由呢度入手：我自己一個用，唔使等批准");
    checkContains("最大缺口 panel", rep.gap, "最大缺口：架構（E）");
    checkContains("最大缺口 diag", rep.gap, "有零散紀錄，但未有結構；要整理成一份可查、可以返到原件嘅知識庫。");
    checkContains("最大缺口 fix", rep.gap, "建議下一步：揀你講過嘅「一眼睇得出」例子");
    checkContains("建議起點 heading 含目的", rep.startingH3, "為咗「一年內接到 5 個長期客戶」：建議起點 L3 · 落地陪跑 — 跑通一次真工作");
    checkContains("建議起點 desc", rep.starting, "你方向清楚、基礎已有。係時候用一件真實工作跑通一次");
    checkContains("建議起點 steps", rep.starting, "交付：跑通嘅系統＋回測案例＋交接文件。");
    checkContains("兩星期最細一步 目標", rep.twoWeeks, "目標：一年內接到 5 個長期客戶");
    checkContains("兩星期最細一步 state action", rep.twoWeeks, "停止再睇新課程、新工具兩星期");
    checkContains("兩星期最細一步 challenge", rep.twoWeeks, "你話太難、未開始已經焦慮：將範圍縮到十分一");
    checkContains("兩星期最細一步 結尾", rep.twoWeeks, "兩星期後：帶住你做出嚟嘅成品（或者你試過嘅結果），再返嚟睇下一步。");
    checkContains("四角度診斷 G", rep.angles, "G · 目標（6/6 · 穩固）");
    checkContains("四角度診斷 E", rep.angles, "E · 架構（4/6 · 成形）");
    checkContains("四角度診斷 A", rep.angles, "A · 代理（4/6 · 成形）");
    checkContains("四角度診斷 R", rep.angles, "R · 例行（5/6 · 穩固）");
    checkContains("四角度診斷 E diag", rep.angles, "有零散紀錄，但未有結構");
    check("employee 報告冇創業者加問 panel", rep.founder === null, String(rep.founder));
    checkContains("CTA heading", rep.cta, "下一步：想我幫你手？");
    checkContains("CTA 文案", rep.cta, "將呢份報告傳送俾我（阿南），我會睇完再同你傾：你而家最值得開始嘅一步係咩。");
    checkContains("CTA 私隱提示", rep.cta, "你嘅答案而家只存喺你部裝置；按上面嘅掣先會交俾顧問。");
    check("WhatsApp link 正確", rep.waHref.indexOf("https://wa.me/85293841048?text=") === 0, rep.waHref.slice(0, 80));
    const waText = decodeQueryParam(rep.waHref, "text");
    checkContains("WhatsApp 摘要：標題", waText, "GEAR AI 顧問初步診斷");
    checkContains("WhatsApp 摘要：日期", waText, "日期：");
    checkContains("WhatsApp 摘要：身份", waText, "身份：打工（受僱）");
    checkContains("WhatsApp 摘要：稱呼", waText, "稱呼：陳大文");
    checkContains("WhatsApp 摘要：行業", waText, "行業／工作：設計");
    checkContains("WhatsApp 摘要：團隊", waText, "團隊：2–10 人");
    checkContains("WhatsApp 摘要：目的", waText, "你想做成：" + EMPLOYEE.p1);
    checkContains("WhatsApp 摘要：最卡", waText, "最卡：唔夠時間");
    checkContains("WhatsApp 摘要：目的狀態", waText, "目的狀態：延緩（探索緊、未承諾）");
    checkContains("WhatsApp 摘要：難度", waText, "難度：太難，未開始已經覺得焦慮");
    checkContains("WhatsApp 摘要：G 分", waText, "G 目標：6/6");
    checkContains("WhatsApp 摘要：E 分", waText, "E 架構：4/6");
    checkContains("WhatsApp 摘要：A 分", waText, "A 代理：4/6");
    checkContains("WhatsApp 摘要：R 分", waText, "R 例行：5/6");
    checkContains("WhatsApp 摘要：總分", waText, "總分：19/24");
    checkContains("WhatsApp 摘要：建議起點", waText, "建議起點：L3 · 落地陪跑 — 跑通一次真工作");
    checkContains("WhatsApp 摘要：最大缺口", waText, "最大缺口：架構（E）");
    checkContains("WhatsApp 摘要：兩星期最細一步", waText, "兩星期最細一步：停止再睇新課程、新工具兩星期。揀一件你識做七成嘅事");
    checkContains("WhatsApp 摘要：難度調整", waText, "難度調整：你話太難、未開始已經焦慮");
    checkContains("WhatsApp 摘要：回答紀錄", waText, "— 回答紀錄 —");
    checkContains("WhatsApp 摘要：scope 動態 label", waText, "你嘅 AI 系統係為自己用，定係要同公司／同事夾？：我自己一個用，唔使等批准");
    checkContains("WhatsApp 摘要：題目原文", waText, "唔考慮 AI、唔考慮錢同時間，你而家心底最想做成的係咩事？：" + EMPLOYEE.p1);
    check("Email link 正確", rep.mailHref.indexOf("mailto:delicclub@gmail.com?subject=") === 0, rep.mailHref.slice(0, 80));
    check("Email subject 正確", decodeQueryParam(rep.mailHref, "subject") === "GEAR AI 顧問初步診斷報告｜陳大文", decodeQueryParam(rep.mailHref, "subject"));
    checkContains("Email body 摘要", decodeQueryParam(rep.mailHref, "body"), "總分：19/24");
    check("bookingUrl 正確", rep.bookingHref === "https://www.delicclub.ai/courses/gear", String(rep.bookingHref));
    ["share", "whatsapp", "email", "booking", "copy", "print", "edit", "restart"].forEach((act) =>
      check("報告有按鈕：" + act, rep.actions.indexOf(act) >= 0, JSON.stringify(rep.actions))
    );
    ["分享／傳送結果", "WhatsApp 傳送", "Email 傳送", "了解 GEAR 課程", "複製結果摘要", "列印／存 PDF", "修改答案", "重新填寫"].forEach((t) =>
      check("報告按鈕文字：" + t, rep.shareText.indexOf(t) >= 0, JSON.stringify(rep.shareText))
    );
    check("document.title 格式正確", /^GEAR AI 顧問診斷報告｜陳大文｜\d{4}\/\d{2}\/\d{2}$/.test(rep.title), rep.title);
    checkContains("列印 header 有姓名同日期", rep.printHead, "陳大文");
    checkContains("報告 footer 有顧問資料", rep.footnote, "阿南｜GEAR 課程設計者");
    checkContains("報告 footer 品牌版本", rep.footnote, "GEAR｜智能時代的個人進化系統");
    // 截圖（先捲返頂）
    await c.evaluate(`window.scrollTo(0, 0)`);
    await sleep(200);
    await c.screenshot(path.join(shotsDir, "report-desktop-1440x900.png"));
    // full page screenshot
    const pageH = await c.evaluate(`document.documentElement.scrollHeight`);
    const shot = await c.send("Page.captureScreenshot", {
      format: "png",
      fromSurface: true,
      captureBeyondViewport: true,
      clip: { x: 0, y: 0, width: 1440, height: pageH, scale: 1 },
    });
    fs.writeFileSync(path.join(shotsDir, "report-desktop-full.png"), Buffer.from(shot.data, "base64"));
    // 複製摘要
    await c.evaluate(`window.scrollTo(0, 0)`);
    await c.click('[data-act="copy"]');
    await sleep(350);
    const toastTxt = await c.evaluate(`document.querySelector('#toast')?.textContent || ''`);
    checkContains("複製摘要後 toast 提示", toastTxt, "已複製診斷結果");
    // 分享 fallback（headless 冇系統分享，stub 走 navigator.share 不存在嘅路徑 → 複製 + toast）
    await sleep(1900);
    await c.evaluate(`Object.defineProperty(navigator, 'share', { value: undefined, configurable: true })`);
    await c.click('[data-act="share"]');
    await sleep(450);
    const shareToast = await c.evaluate(`document.querySelector('#toast')?.textContent || ''`);
    checkContains("分享／傳送結果 fallback 有 toast 回饋", shareToast, "已複製結果摘要");
    // print media 檢查
    await c.send("Emulation.setEmulatedMedia", { media: "print" });
    await sleep(200);
    const printState = await c.evaluate(`(() => {
      const cs = (s) => { const el = document.querySelector(s); return el ? getComputedStyle(el) : null; };
      return {
        printHead: cs('.print-head')?.display,
        topbar: cs('.report-topbar')?.display,
        canvas: cs('.game-canvas')?.display,
        actions: cs('.report-actions')?.display,
        bodyBg: getComputedStyle(document.body).backgroundColor,
        cardBg: cs('.report-card')?.backgroundColor,
      };
    })()`);
    check("列印模式：print-head 顯示", printState.printHead === "block", JSON.stringify(printState));
    check("列印模式：topbar 隱藏", printState.topbar === "none", JSON.stringify(printState));
    check("列印模式：canvas 隱藏", printState.canvas === "none", JSON.stringify(printState));
    check("列印模式：動作按鈕隱藏", printState.actions === "none", JSON.stringify(printState));
    check("列印模式：body 白底", printState.bodyBg === "rgb(255, 255, 255)", String(printState.bodyBg));
    await c.send("Emulation.setEmulatedMedia", { media: "screen" });

    section("Desktop：修改答案");
    await c.click('[data-act="edit"]');
    await waitCardStation(c, "why");
    await waitHudProgress(c, "第 1 / 8 站");
    check("修改答案返第一站 q1", (await c.evaluate(`document.querySelector('.q-count')?.textContent`)) === "第 1 / 3 題");
    const p1AfterEdit = await c.evaluate(`document.querySelector('textarea[data-q="p1"]')?.value`);
    check("修改答案後 p1 答案仍在", p1AfterEdit === EMPLOYEE.p1, String(p1AfterEdit));
    await c.click('[data-act="next-question"]');
    await sleep(100);
    await c.click('[data-act="next-question"]');
    await sleep(100);
    check("修改答案後 p3 答案仍在", (await c.evaluate(`document.querySelector('textarea[data-q="p3"]')?.value`)) === EMPLOYEE.p3);
    check("修改答案後寶石仍亮", (await c.evaluate(`[...document.querySelectorAll('.gem-slot')].every(x => x.dataset.on === '1')`)) === true);
    await c.click('[data-act="close-card"]');
    await waitNoCard(c);
    await c.waitFor(`!document.querySelector('[data-act="goto-report"]') === false`, { timeout: 4000, label: "报告按钮" });
    await c.click('[data-act="goto-report"]');
    await waitReport(c);
    check("由修改答案回到報告仍有原本內容", (await reportTexts(c)).total.indexOf("總分 19 / 24") >= 0);

    section("Desktop：重新填寫");
    await c.click('[data-act="restart"]');
    await waitLanding(c);
    const afterRestart = await c.evaluate(`(() => ({
      btns: [...document.querySelectorAll('.landing-actions button')].map(x => x.textContent.trim()),
      store: localStorage.getItem('gear_consult_diag_game_v1'),
      screen: document.querySelector('.app')?.dataset.screen,
    }))()`);
    check("重新填寫回首頁", afterRestart.screen === "landing");
    check("重新填寫清空 localStorage", afterRestart.store === null, String(afterRestart.store));
    check("重新填寫後按鈕變返「開始旅程」", afterRestart.btns.length === 1 && afterRestart.btns[0] === "開始旅程", JSON.stringify(afterRestart.btns));

    await checkCleanConsole(c, "Desktop employee 全流程");
  } catch (e) {
    try {
      await c.screenshot(path.join(shotsDir, "failure-desktop.png"));
    } catch (err) {
      /* ignore */
    }
    throw e;
  } finally {
    await b.close();
  }
}

async function testWorldInteraction() {
  const b = await launchChrome({ width: 1440, height: 900 });
  const c = b.client;
  try {
    section("Desktop：世界移動（鍵盤 / pointer / 站點 beacon）");
    await c.navigate(indexUrl);
    await sleep(1400);
    await startFreshFromLanding(c);
    await c.click('[data-act="close-card"]');
    await waitNoCard(c);
    await sleep(700);
    const p0 = await c.evaluate(`window.__GEAR_GAME__.getPlayer()`);
    // 鍵盤 D 向右行
    await c.key("d");
    await sleep(650);
    await c.keyUp("d");
    await sleep(120);
    const p1 = await c.evaluate(`window.__GEAR_GAME__.getPlayer()`);
    check("鍵盤 WASD 可移動角色", p1.x - p0.x > 90, JSON.stringify({ p0, p1 }));
    // 方向鍵向上
    await c.key("ArrowUp");
    await sleep(450);
    await c.keyUp("ArrowUp");
    await sleep(120);
    const p2 = await c.evaluate(`window.__GEAR_GAME__.getPlayer()`);
    check("方向鍵可移動角色", p1.y - p2.y > 50, JSON.stringify({ p1, p2 }));
    // Pointer 點擊移動
    const beforePtr = await c.evaluate(`window.__GEAR_GAME__.getPlayer()`);
    await c.clickAt(1080, 640);
    await sleep(900);
    const afterPtr = await c.evaluate(`window.__GEAR_GAME__.getPlayer()`);
    const movedPtr = Math.hypot(afterPtr.x - beforePtr.x, afterPtr.y - beforePtr.y);
    check("Pointer 點擊地面可移動角色", movedPtr > 60, JSON.stringify({ beforePtr, afterPtr, movedPtr }));
    await c.screenshot(path.join(shotsDir, "journey-world-desktop-1440x900.png"));

    // 行返去 why 站附近 → 自動打開對話卡
    const posNow = await c.evaluate(`window.__GEAR_GAME__.getPlayer()`);
    const dxToWhy = 320 - posNow.x;
    const dyToWhy = 1138 - posNow.y;
    if (Math.abs(dxToWhy) > 40) {
      const k = dxToWhy < 0 ? "a" : "d";
      await c.key(k);
      await sleep((Math.abs(dxToWhy) / 235) * 1000);
      await c.keyUp(k);
      await sleep(100);
    }
    if (Math.abs(dyToWhy) > 40) {
      const k = dyToWhy < 0 ? "w" : "s";
      await c.key(k);
      await sleep((Math.abs(dyToWhy) / 235) * 1000);
      await c.keyUp(k);
    }
    await waitCardStation(c, "why", 6000);
    check("行到站點附近自動打開該站對話卡", (await c.evaluate(`window.__GEAR_GAME__.scene.cardOpen`)) === true);
    await c.click('[data-act="close-card"]');
    await waitNoCard(c);
    await sleep(900);
    // 點站點標籤 → 開卡
    const labelPoint = await c.evaluate(`(() => {
      const sc = window.__GEAR_GAME__.scene;
      const cam = sc.cameras.main;
      const label = sc.stationObjs.why.label;
      const m = label.getWorldTransformMatrix();
      const sx = (m.tx - cam.worldView.x) * cam.zoom;
      const sy = (m.ty - cam.worldView.y) * cam.zoom;
      return { sx, sy, wx: m.tx, wy: m.ty, cam: { x: cam.worldView.x, y: cam.worldView.y, zoom: cam.zoom } };
    })()`);
    if (labelPoint.sx > 5 && labelPoint.sx < 1435 && labelPoint.sy > 5 && labelPoint.sy < 895) {
      await c.clickAt(labelPoint.sx, labelPoint.sy);
      await waitCardStation(c, "why", 3000);
      check("點站點標籤可打開該站對話卡", (await c.evaluate(`window.__GEAR_GAME__.scene.cardOpen`)) === true);
      await c.click('[data-act="close-card"]');
      await waitNoCard(c);
    } else {
      console.log("  (站點標籤唔在 viewport 內，略過標籤點擊檢查)", JSON.stringify(labelPoint));
    }
    // 「前往下一站/開始回答」按鈕開卡
    await waitNoCard(c);
    await c.waitFor(`document.querySelector('[data-act="goto-station"]') !== null`, { label: "goto-station" });
    await c.click('[data-act="goto-station"]');
    await waitCardStation(c, "why");
    check("HUD「開始回答」按鈕可打開對話卡", true);

    await checkCleanConsole(c, "Desktop 世界互動");
  } catch (e) {
    try {
      await c.screenshot(path.join(shotsDir, "failure-world.png"));
    } catch (err) {
      /* ignore */
    }
    throw e;
  } finally {
    await b.close();
  }
}

async function testFounderBranch() {
  const b = await launchChrome({ width: 1440, height: 900 });
  const c = b.client;
  try {
    section("Desktop：創業分支（創業者花園 f1/f2/f3）");
    await c.navigate(indexUrl);
    await sleep(1400);
    await startFreshFromLanding(c);
    await fillStation(c, "why", FOUNDER, { skip: {} });
    await waitCardStation(c, "now");
    await fillStation(c, "now", FOUNDER, { skip: { p7: true } });
    await waitNoCard(c);
    await c.click('[data-act="goto-station"]');
    await waitCardStation(c, "reflect");
    await c.click('[data-act="echo-continue"]');
    await waitCardStation(c, "G");
    await fillStation(c, "G", FOUNDER, { skip: { g3_what: true } });
    await waitCardStation(c, "E");
    await fillStation(c, "E", FOUNDER, { skip: { e2_what: true } });
    await waitCardStation(c, "A");
    await fillStation(c, "A", FOUNDER);
    await waitCardStation(c, "R");
    await fillStation(c, "R", FOUNDER);
    await waitCardStation(c, "bg");
    await waitHudProgress(c, "第 8 / 8 站");
    await c.click('button.opt[data-q="persona"][data-value="founder"]');
    await sleep(150);
    await waitHudProgress(c, "第 8 / 9 站");
    check("揀創業後站數自動變 9（創業加問 1 站）", (await c.evaluate(`document.querySelector('[data-testid="hud-progress"]')?.textContent`)) === "第 8 / 9 站");
    await c.click('[data-act="next-question"]');
    await sleep(150);
    const scopeQ = await c.evaluate(`(() => ({
      label: document.querySelector('.q-label')?.textContent,
      opts: [...document.querySelectorAll('button.opt[data-q="scope"]')].map(x => x.querySelector('.opt-txt').textContent),
    }))()`);
    check("scope 題目跟 founder PERSONAS.scopeQ", scopeQ.label === "你最想 AI 幫你頂住生意邊一面？", scopeQ.label);
    check("founder scope 選項 4 個", scopeQ.opts.length === 4, JSON.stringify(scopeQ.opts));
    await c.click('button.opt[data-q="scope"][data-value="delivery"]');
    await c.click('[data-act="next-question"]');
    await sleep(100);
    await c.typeInto('[data-q="name"]', FOUNDER.name);
    await c.click('[data-act="next-question"]');
    await sleep(100);
    const tradeQ = await c.evaluate(`(() => ({
      label: document.querySelector('.q-label')?.textContent,
      ph: document.querySelector('[data-q="trade"]')?.getAttribute('placeholder'),
    }))()`);
    check("trade label 跟 founder", tradeQ.label === "你做緊咩生意或服務？", tradeQ.label);
    check("trade placeholder 跟 founder", tradeQ.ph === "例：設計工作室、網店、顧問服務、內容創作", String(tradeQ.ph));
    await c.typeInto('[data-q="trade"]', FOUNDER.trade);
    await c.click('[data-act="next-question"]');
    await sleep(100);
    const teamLabel = await c.evaluate(`document.querySelector('.q-label')?.textContent`);
    check("team label 跟 founder", teamLabel === "你而家有幾多人幫手？（包括兼職、外包）", teamLabel);
    await c.click('button.opt[data-q="team"][data-value="2-10"]');
    await c.click('[data-act="next-question"]');
    await sleep(100);
    await c.click('button.opt[data-q="c2"][data-value="一個月內"]');
    await c.click('[data-act="next-question"]');
    await sleep(100);
    // c3 可略，直接完成
    await c.click('[data-act="finish-station"]');
    // 應該多咗「創業者花園」一站
    await waitCardStation(c, "founder", 9000);
    await waitHudProgress(c, "第 9 / 9 站");
    check("創業分支多咗創業者花園一站", (await c.evaluate(`document.querySelector('.dialogue-card')?.dataset.station`)) === "founder");
    checkContains("創業者花園 kicker", await c.evaluate(`document.querySelector('.card-kicker-row .kicker')?.textContent || ''`), "創業者加問");
    const f1Label = await c.evaluate(`document.querySelector('.q-label')?.textContent || ''`);
    checkContains("f1 題目原文", f1Label, "品牌｜哪怕冇人俾錢，你都癡迷咗多年嘅係咩？");
    await fillStation(c, "founder", FOUNDER, { skip: {} });
    await waitReport(c);
    const rep = await reportTexts(c);
    check("創業報告有「創業者加問」panel", rep.founder !== null);
    checkContains("創業者加問 heading", rep.founder, "創業者加問：品牌／內容／產品");
    checkContains("創業者加問 f1", rep.founder, "品牌（點解揀你）：" + FOUNDER.f1);
    checkContains("創業者加問 f2", rep.founder, "內容（邊個認識你）：" + FOUNDER.f2);
    checkContains("創業者加問 f3", rep.founder, "產品（你做咩）：" + FOUNDER.f3);
    checkContains("創業身份透鏡", rep.persona, "以你「創業（自己生意／一人公司）」嚟講");
    checkContains("創業 scope 顯示", rep.persona, "你想由呢度入手：客戶交付／服務");
    // 分數：G 3, E 6, A 6, R 3 → 18 → L3
    checkContains("創業報告總分 18 / 24", rep.total, "總分 18 / 24");
    check("創業報告 L3", rep.badge === "L3 · 落地陪跑", String(rep.badge));
    const waText = decodeQueryParam(rep.waHref, "text");
    checkContains("創業 WhatsApp 摘要身份", waText, "身份：創業（自己生意／一人公司）");
    checkContains("創業 WhatsApp 摘要 創業者答案", waText, "品牌｜哪怕冇人俾錢，你都癡迷咗多年嘅係咩？你幫自己解決過、而其他人仍然苦惱嘅問題係咩？：" + FOUNDER.f1);
    await c.screenshot(path.join(shotsDir, "report-founder-desktop-1440x900.png"));
    await checkCleanConsole(c, "Desktop 創業分支");
  } catch (e) {
    try {
      const dbg = await c.evaluate(`({ card: document.querySelector('.dialogue-card')?.dataset.station, q: document.querySelector('.q-label')?.textContent, count: document.querySelector('.q-count')?.textContent, err: document.querySelector('[data-testid="error-msg"]')?.textContent, hud: document.querySelector('[data-testid="hud-progress"]')?.textContent, active: document.activeElement && document.activeElement.tagName + ':' + document.activeElement.getAttribute('data-q') })`);
      console.error("  [DEBUG founder failure]", JSON.stringify(dbg), "exceptions:", JSON.stringify(c.exceptions));
      await c.screenshot(path.join(shotsDir, "failure-founder.png"));
    } catch (err) {
      /* ignore */
    }
    throw e;
  } finally {
    await b.close();
  }
}

async function testMobile() {
  const b = await launchChrome({ width: 390, height: 844 });
  const c = b.client;
  try {
    section("Mobile 390×844：Landing / 遊戲中 / bottom sheet");
    await c.navigate(indexUrl);
    await sleep(1600);
    const ov = await checkNoOverflow(c);
    check("Mobile Landing 無橫向溢出", ov.sw <= ov.iw + 1, JSON.stringify(ov));
    const startRect = await c.evaluate(`(() => {
      const el = document.querySelector('[data-act="start"]');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, w: r.width, h: r.height, vw: innerWidth, vh: innerHeight };
    })()`);
    check("Mobile 開始按鈕喺 viewport 內", startRect && startRect.left >= 0 && startRect.right <= startRect.vw && startRect.w >= 200 && startRect.h >= 48, JSON.stringify(startRect));
    await c.screenshot(path.join(shotsDir, "landing-mobile-390x844.png"));
    await c.click('.landing-actions [data-act="start"]');
    await waitCardStation(c, "why");
    await sleep(500);
    const sheet = await c.evaluate(`(() => {
      const card = document.querySelector('.dialogue-card');
      const r = card.getBoundingClientRect();
      const ta = document.querySelector('textarea[data-q="p1"]');
      const cs = ta ? getComputedStyle(ta) : null;
      const optStyle = (() => { const o = document.querySelector('.opt'); return o ? getComputedStyle(o) : null; })();
      const hud = document.querySelector('.hud');
      const hr = hud ? hud.getBoundingClientRect() : null;
      return {
        card: { left: r.left, right: r.right, top: r.top, bottom: r.bottom, w: r.width, h: r.height, vh: innerHeight, vw: innerWidth },
        inputFont: cs ? cs.fontSize : null,
        overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
        hudRight: hr ? hr.right : null,
        closeRect: (() => { const x = document.querySelector('[data-act="close-card"]'); const rr = x.getBoundingClientRect(); return { left: rr.left, right: rr.right, top: rr.top, bottom: rr.bottom }; })(),
      };
    })()`);
    check("Mobile 對話卡係 bottom sheet（貼底、高約 70vh）", Math.abs(sheet.card.bottom - sheet.card.vh) <= 2 && Math.abs(sheet.card.h / sheet.card.vh - 0.7) < 0.03, JSON.stringify(sheet.card));
    check("Mobile 對話卡闊度貼齊 viewport", Math.abs(sheet.card.w - 390) <= 1 && sheet.card.left >= -1 && sheet.card.right <= 391, JSON.stringify(sheet.card));
    check("Mobile input font-size >= 16px", parseFloat(sheet.inputFont) >= 16, String(sheet.inputFont));
    check("Mobile 無橫向溢出", !sheet.overflowX);
    check("Mobile HUD 關閉按鈕喺 viewport 內", sheet.closeRect.right <= 391 && sheet.closeRect.left >= 0, JSON.stringify(sheet.closeRect));
    await c.screenshot(path.join(shotsDir, "journey-card-mobile-390x844.png"));
    // 檢查選項高度（揀 p2 之前的電台題？why 全部長答；去 p4 試電台）—— 直接量度之後 now 站
    // 填 why 並自動行去 now，測試手機流程
    await c.typeInto('[data-q="p1"]', "手機測試目的");
    await c.click('[data-act="next-question"]');
    await sleep(100);
    await c.typeInto('[data-q="p2"]', "手機測試原因");
    await c.click('[data-act="next-question"]');
    await sleep(100);
    await c.typeInto('[data-q="p3"]', "手機測試 12 個月");
    await c.click('[data-act="finish-station"]');
    await waitCardStation(c, "now", 9000);
    await waitHudProgress(c, "第 2 / 8 站");
    await sleep(400);
    const optInfo = await c.evaluate(`(() => {
      const opts = [...document.querySelectorAll('.opt')];
      return {
        count: opts.length,
        minH: Math.min(...opts.map(o => o.getBoundingClientRect().height)),
        labelFont: (() => { const l = document.querySelector('.q-label'); return l ? parseFloat(getComputedStyle(l).fontSize) : null; })(),
      };
    })()`);
    check("Mobile 選項 ≥ 52px 高", optInfo.minH >= 52, JSON.stringify(optInfo));
    check("Mobile 題目字體足夠大", optInfo.labelFont >= 16, JSON.stringify(optInfo));
    await c.screenshot(path.join(shotsDir, "journey-now-mobile-390x844.png"));
    // 關卡睇世界
    await c.click('[data-act="close-card"]');
    await waitNoCard(c);
    await sleep(900);
    const worldMobile = await c.evaluate(`(() => {
      const btn = document.querySelector('[data-act="goto-station"]');
      const r = btn ? btn.getBoundingClientRect() : null;
      const canvas = document.querySelector('.game-canvas canvas');
      const cr = canvas ? canvas.getBoundingClientRect() : null;
      return {
        btn: r ? { left: r.left, right: r.right, top: r.top, bottom: r.bottom, text: btn.textContent.trim() } : null,
        canvas: cr ? { w: cr.width, h: cr.height } : null,
        overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
        player: window.__GEAR_GAME__ ? window.__GEAR_GAME__.getPlayer() : null,
      };
    })()`);
    check("Mobile HUD 按鈕喺 viewport 內且可點", worldMobile.btn && worldMobile.btn.left >= 0 && worldMobile.btn.right <= 391 && worldMobile.btn.bottom <= 845, JSON.stringify(worldMobile.btn));
    check("Mobile canvas 尺寸正確", worldMobile.canvas && Math.abs(worldMobile.canvas.w - 390) <= 1 && Math.abs(worldMobile.canvas.h - 844) <= 1, JSON.stringify(worldMobile.canvas));
    check("Mobile 世界無橫向溢出", !worldMobile.overflowX);
    await c.screenshot(path.join(shotsDir, "journey-world-mobile-390x844.png"));
    // 用按鈕開返卡
    await c.click('[data-act="goto-station"]');
    await waitCardStation(c, "now");

    section("Mobile 390×844：報告排版");
    await c.evaluate(`(() => {
      const data = {
        answers: ${JSON.stringify(EMPLOYEE)},
        screen: "report",
        stationIndex: 7,
        questionIndex: 0,
        hintsOn: false,
        savedAt: Date.now()
      };
      localStorage.setItem("gear_consult_diag_game_v1", JSON.stringify(data));
    })()`);
    await c.send("Page.reload");
    await sleep(1500);
    await waitLanding(c);
    await c.click('.landing-actions [data-act="resume"]');
    await waitReport(c);
    const mrep = await c.evaluate(`(() => {
      const ov = document.documentElement.scrollWidth > window.innerWidth + 1;
      const radar = document.querySelector('[data-testid="radar-svg"]');
      const rr = radar.getBoundingClientRect();
      const btns = [...document.querySelectorAll('.report-card .btn')];
      const badBtns = btns.filter(b => { const r = b.getBoundingClientRect(); return r.left < -1 || r.right > window.innerWidth + 1; }).map(b => b.textContent.trim());
      const card = document.querySelector('.report-card').getBoundingClientRect();
      return { ov, radarW: rr.width, lensCount: document.querySelectorAll('.radar-lbl').length, badBtns, cardLeft: card.left, cardRight: card.right, vw: window.innerWidth };
    })()`);
    check("Mobile 報告無橫向溢出", !mrep.ov, JSON.stringify(mrep));
    check("Mobile 報告雷達圖正常", mrep.radarW > 120 && mrep.lensCount === 4, JSON.stringify(mrep));
    check("Mobile 報告按鈕全部喺 viewport 內", mrep.badBtns.length === 0, JSON.stringify(mrep.badBtns));
    await c.evaluate(`window.scrollTo(0,0)`);
    await sleep(150);
    await c.screenshot(path.join(shotsDir, "report-mobile-390x844.png"));
    await checkCleanConsole(c, "Mobile 390×844");
  } catch (e) {
    try {
      await c.screenshot(path.join(shotsDir, "failure-mobile.png"));
    } catch (err) {
      /* ignore */
    }
    throw e;
  } finally {
    await b.close();
  }
}

async function testReducedMotion() {
  const b = await launchChrome({ width: 1280, height: 800 });
  const c = b.client;
  try {
    section("prefers-reduced-motion：可正常運作");
    await c.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "reduce" }],
    });
    await c.navigate(indexUrl);
    await sleep(1300);
    await c.click('.landing-actions [data-act="start"]');
    await waitCardStation(c, "why");
    const rm = await c.evaluate(`({ reduced: window.__GEAR_GAME__.scene.reducedMotion, mode: window.__GEAR_GAME__.getMode() })`);
    check("reduced-motion 有傳入 Phaser scene", rm.reduced === true, JSON.stringify(rm));
    await fillStation(c, "why", { p1: "減動態測試", p2: "原因", p3: "目標" });
    await waitCardStation(c, "now");
    check("reduced-motion 下流程照跑", (await c.evaluate(`document.querySelector('.dialogue-card')?.dataset.station`)) === "now");
    await checkCleanConsole(c, "reduced-motion");
  } catch (e) {
    try {
      await c.screenshot(path.join(shotsDir, "failure-reduced.png"));
    } catch (err) {
      /* ignore */
    }
    throw e;
  } finally {
    await b.close();
  }
}

async function main() {
  fs.mkdirSync(shotsDir, { recursive: true });
  const t0 = Date.now();
  const only = process.argv[2] || "";
  try {
    if (!only || only === "employee") await testDesktopEmployee();
    if (!only || only === "world") await testWorldInteraction();
    if (!only || only === "founder") await testFounderBranch();
    if (!only || only === "mobile") await testMobile();
    if (!only || only === "reduced") await testReducedMotion();
  } catch (e) {
    console.error("\n*** 測試中止：", e.message);
    const failed = results.filter((r) => !r.ok);
    console.error("已通過 " + results.filter((r) => r.ok).length + " 項，失敗 " + failed.length + " 項");
    process.exit(1);
  }
  const passed = results.filter((r) => r.ok).length;
  console.log("\n================================================");
  console.log("全部通過：" + passed + " / " + results.length + " 項檢查（" + ((Date.now() - t0) / 1000).toFixed(1) + "s）");
  console.log("截圖目錄：" + shotsDir);
  fs.writeFileSync(
    path.join(appDir, "e2e-results.json"),
    JSON.stringify({ passed, total: results.length, results, finishedAt: new Date().toISOString() }, null, 2)
  );
}

main();
