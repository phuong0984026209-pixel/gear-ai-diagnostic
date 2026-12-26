import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.resolve(__dirname, "..");
const repoRoot = path.resolve(appDir, "..");
const distHtml = path.join(appDir, "dist", "index.html");
const target = path.join(repoRoot, "index.html");

if (!fs.existsSync(distHtml)) {
  console.error("找不到 app/dist/index.html，請先執行 vite build");
  process.exit(1);
}

const html = fs.readFileSync(distHtml, "utf8");

// 檢查有冇引用外部 script / css / font / img
const forbiddenTags = [
  ...html.matchAll(/<(?:script|link|img|source|video|audio)[^>]*(?:src|href)=["'](?:https?:)?\/\/[^"']+["'][^>]*>/gi),
];
const externalCssUrls = [...html.matchAll(/url\(\s*["']?(?:https?:)?\/\/[^)"']+["']?\s*\)/gi)];
if (forbiddenTags.length) {
  console.warn("警告：發現外部資源標籤：", forbiddenTags.map((m) => m[0]));
}
if (externalCssUrls.length) {
  console.warn("警告：發現 CSS 外部 url()：", externalCssUrls.map((m) => m[0]));
}

fs.writeFileSync(target, html);
const bytes = Buffer.byteLength(html);
console.log(`已複製單檔到 ${target}（${(bytes / 1024).toFixed(1)} KB）`);
if (bytes > 4 * 1024 * 1024) {
  console.warn("警告：單檔大於 4MB 目標");
}
