// 內容保留驗證：classic.html（原 v1.0）內所有文字／資料 100% 等於 app/src/data/content.js
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as mod from "../src/data/content.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.resolve(__dirname, "..");
const repoRoot = path.resolve(appDir, "..");
const classicPath = path.join(repoRoot, "classic.html");
const rootHtmlPath = path.join(repoRoot, "index.html");

const classic = fs.readFileSync(classicPath, "utf8");
const scriptMatch = classic.match(/<script>([\s\S]*?)<\/script>/);
if (!scriptMatch) throw new Error("classic.html 找唔到 script");
const script = scriptMatch[1];
const start = script.indexOf("var CONFIG = {");
const end = script.indexOf("var state = {");
if (start < 0 || end < 0) throw new Error("classic.html 找唔到常數區塊");
const code = script.slice(start, end);
const orig = new Function(
  code +
    "\nreturn { CONFIG, STORE, STEPS, HINTS, PERSONAS, ANGLES, ANGLE_ORDER, ANGLE_LABEL, LEVELS, STATE_INFO, CHALLENGE_INFO };"
)();

const keys = [
  "CONFIG",
  "STORE",
  "STEPS",
  "HINTS",
  "PERSONAS",
  "ANGLES",
  "ANGLE_ORDER",
  "ANGLE_LABEL",
  "LEVELS",
  "STATE_INFO",
  "CHALLENGE_INFO",
];
let ok = true;
for (const k of keys) {
  const a = JSON.stringify(orig[k]);
  const b = JSON.stringify(mod[k]);
  const same = a === b;
  console.log((same ? "PASS " : "FAIL ") + k + (same ? "" : " 內容唔一致"));
  if (!same) {
    ok = false;
    console.log("  classic:", a.slice(0, 200));
    console.log("  module :", b.slice(0, 200));
  }
}
const founderStepOrig = orig.STEPS.find((s) => s.id === "founder");
const founderStepMod = mod.STEPS.find((s) => s.id === "founder");
const whenOk =
  typeof founderStepOrig.when === "function" &&
  typeof founderStepMod.when === "function" &&
  founderStepOrig.when({ persona: "founder" }) === true &&
  founderStepMod.when({ persona: "founder" }) === true &&
  founderStepOrig.when({ persona: "employee" }) === false &&
  founderStepMod.when({ persona: "employee" }) === false &&
  founderStepOrig.when({}) === false &&
  founderStepMod.when({}) === false;
console.log((whenOk ? "PASS " : "FAIL ") + "STEPS.founder.when 行為一致");
if (!whenOk) ok = false;

const hintCount = Object.keys(mod.HINTS).length;
console.log("HINTS 題目提示數：" + hintCount);
const totalQ = mod.STEPS.reduce((n, s) => n + s.questions.length, 0);
console.log("STEPS 總題數：" + totalQ + "（" + mod.STEPS.map((s) => s.id + ":" + s.questions.length).join(", ") + "）");

// 確認單檔 build 無外部 script/css/font/img 引用
const html = fs.readFileSync(rootHtmlPath, "utf8");
const extTags = [...html.matchAll(/<(?:script|link|img|source|video|audio|iframe)[^>]*(?:src|href)=["'](?:https?:)?\/\/[^"']+["'][^>]*>/gi)];
const extCss = [...html.matchAll(/url\(\s*["']?(?:https?:)?\/\/[^)"']+["']?\s*\)/gi)];
console.log((extTags.length === 0 ? "PASS " : "FAIL ") + "root index.html 無外部 script/css/img/font 標籤" + (extTags.length ? " " + extTags.map((m) => m[0]).join(" | ") : ""));
console.log((extCss.length === 0 ? "PASS " : "FAIL ") + "root index.html CSS 無外部 url()" + (extCss.length ? " " + extCss.map((m) => m[0]).join(" | ") : ""));
if (extTags.length || extCss.length) ok = false;
const size = Buffer.byteLength(html);
console.log((size < 4 * 1024 * 1024 ? "PASS " : "FAIL ") + "root index.html 大小 " + (size / 1024).toFixed(1) + " KB < 4MB");
if (size >= 4 * 1024 * 1024) ok = false;
// classic 與 git HEAD 版本一致（工作樹檔案）
console.log("classic.html 大小：" + (Buffer.byteLength(classic) / 1024).toFixed(1) + " KB");
if (!ok) process.exit(1);
console.log("\n內容驗證全部通過");
