// 極簡 CDP client（Node 24 內建 fetch + WebSocket，零額外 dependency）
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

export function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

export async function launchChrome({ width = 1440, height = 900, port } = {}) {
  const dbgPort = port || 9300 + Math.floor(Math.random() * 500);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "gear-e2e-"));
  const args = [
    "--headless=new",
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--hide-scrollbars",
    "--mute-audio",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-extensions",
    "--disable-background-networking",
    "--disable-component-update",
    "--disable-sync",
    "--metrics-recording-only",
    "--force-device-scale-factor=1",
    `--window-size=${width},${height}`,
    `--user-data-dir=${profile}`,
    `--remote-debugging-port=${dbgPort}`,
    "about:blank",
  ];
  const child = spawn(CHROME, args, { stdio: "ignore" });
  let ver = null;
  for (let i = 0; i < 80; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${dbgPort}/json/version`);
      if (res.ok) {
        ver = await res.json();
        break;
      }
    } catch (e) {
      /* retry */
    }
    await sleep(150);
  }
  if (!ver) {
    child.kill("SIGKILL");
    throw new Error("Chrome headless 起唔到");
  }
  let targets = await (await fetch(`http://127.0.0.1:${dbgPort}/json/list`)).json();
  let pageTarget = targets.find((t) => t.type === "page");
  if (!pageTarget) {
    const created = await fetch(`http://127.0.0.1:${dbgPort}/json/new?about:blank`, { method: "PUT" });
    pageTarget = await created.json();
  }
  const client = new CDPClient(pageTarget.webSocketDebuggerUrl);
  await client.connect();
  const browser = {
    child,
    port: dbgPort,
    client,
    profile,
    async close() {
      try {
        await client.send("Browser.close");
      } catch (e) {
        /* ignore */
      }
      try {
        child.kill("SIGKILL");
      } catch (e) {
        /* ignore */
      }
      try {
        fs.rmSync(profile, { recursive: true, force: true });
      } catch (e) {
        /* ignore */
      }
    },
  };
  await client.send("Page.enable");
  await client.send("Runtime.enable");
  await client.send("Network.enable");
  await client.send("Log.enable");
  await client.send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: width < 600,
  });
  return browser;
}

export class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.id = 0;
    this.pending = new Map();
    this.handlers = new Map();
    this.consoleErrors = [];
    this.exceptions = [];
    this.requests = [];
    this.logErrors = [];
  }
  connect() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.wsUrl);
      this.ws.onopen = () => {
        this.attachDefaultListeners();
        resolve();
      };
      this.ws.onerror = (e) => reject(new Error("WebSocket error: " + (e.message || "")));
      this.ws.onmessage = (ev) => {
        let msg;
        try {
          msg = JSON.parse(ev.data);
        } catch (e) {
          return;
        }
        if (msg.id && this.pending.has(msg.id)) {
          const { resolve: res, reject: rej } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) rej(new Error(msg.error.message || JSON.stringify(msg.error)));
          else res(msg.result);
        } else if (msg.method) {
          const hs = this.handlers.get(msg.method);
          if (hs) hs.forEach((fn) => fn(msg.params));
        }
      };
      this.ws.onclose = () => {
        for (const { reject } of this.pending.values()) reject(new Error("CDP closed"));
        this.pending.clear();
      };
    });
  }
  attachDefaultListeners() {
    this.on("Runtime.consoleAPICalled", (p) => {
      if (p.type === "error") {
        this.consoleErrors.push(p.args.map((a) => a.value || a.description || "").join(" "));
      }
    });
    this.on("Runtime.exceptionThrown", (p) => {
      const d = p.exceptionDetails;
      this.exceptions.push((d && (d.exception && (d.exception.description || d.exception.value) || d.text)) || "unknown exception");
    });
    this.on("Log.entryAdded", (p) => {
      if (p.entry && (p.entry.level === "error" || p.entry.level === "warning")) {
        // file:// 開頭嘅頁面有時有 favicon 等 warning，全部記錄，測試時篩選
        if (p.entry.level === "error") this.logErrors.push(p.entry.text + " " + (p.entry.url || ""));
      }
    });
    this.on("Network.requestWillBeSent", (p) => {
      this.requests.push(p.request.url);
    });
  }
  on(method, fn) {
    if (!this.handlers.has(method)) this.handlers.set(method, []);
    this.handlers.get(method).push(fn);
  }
  send(method, params) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      try {
        this.ws.send(JSON.stringify({ id, method, params: params || {} }));
      } catch (e) {
        this.pending.delete(id);
        reject(e);
      }
    });
  }
  async evaluate(expression) {
    const res = await this.send("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (res.exceptionDetails) {
      throw new Error("evaluate error: " + JSON.stringify(res.exceptionDetails));
    }
    return res.result ? res.result.value : undefined;
  }
  async waitFor(expression, { timeout = 10000, interval = 100, label = expression } = {}) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      try {
        const v = await this.evaluate(expression);
        if (v) return v;
      } catch (e) {
        /* retry */
      }
      await sleep(interval);
    }
    throw new Error("waitFor timeout: " + label);
  }
  async navigate(url) {
    await this.send("Page.navigate", { url });
    await this.waitFor("document.readyState === 'complete'", { label: "page load" });
  }
  async rect(selector) {
    const expr = `(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return null;
      el.scrollIntoView({ block: "center", inline: "center" });
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, top: r.top, left: r.left };
    })()`;
    return this.evaluate(expr);
  }
  async click(selector, { index = 0, timeout = 5000 } = {}) {
    // 等元素出現
    await this.waitFor(
      `document.querySelectorAll(${JSON.stringify(selector)}).length > ${index}`,
      { timeout, label: "element for click: " + selector }
    );
    const r = await this.evaluate(`(() => {
      const els = document.querySelectorAll(${JSON.stringify(selector)});
      const el = els[${index}];
      if (!el) return null;
      el.scrollIntoView({ block: "center", inline: "center" });
      const b = el.getBoundingClientRect();
      return { x: b.left + b.width / 2, y: b.top + b.height / 2, w: b.width, h: b.height };
    })()`);
    if (!r || r.w === 0 || r.h === 0) throw new Error("element not clickable: " + selector);
    await this.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: r.x, y: r.y });
    await this.send("Input.dispatchMouseEvent", { type: "mousePressed", x: r.x, y: r.y, button: "left", clickCount: 1 });
    await this.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: r.x, y: r.y, button: "left", clickCount: 1 });
    await sleep(60);
  }
  async clickAt(x, y) {
    await this.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
    await this.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
    await this.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
    await sleep(60);
  }
  async typeInto(selector, text) {
    await this.waitFor(`document.querySelector(${JSON.stringify(selector)}) !== null`, { label: "input " + selector });
    await this.evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      el.scrollIntoView({ block: "center" });
      el.focus();
      const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const desc = Object.getOwnPropertyDescriptor(proto, "value");
      desc.set.call(el, " ");
      el.setSelectionRange(1, 1);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    })()`);
    await sleep(40);
    // 清空再真正輸入
    await this.evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      el.select();
      el.focus();
    })()`);
    await this.send("Input.insertText", { text });
    await sleep(60);
  }
  async key(key, { code, windowsVirtualKeyCode } = {}) {
    const map = {
      Enter: { code: "Enter", vk: 13 },
      Escape: { code: "Escape", vk: 27 },
      ArrowRight: { code: "ArrowRight", vk: 39 },
      ArrowLeft: { code: "ArrowLeft", vk: 37 },
      ArrowUp: { code: "ArrowUp", vk: 38 },
      ArrowDown: { code: "ArrowDown", vk: 40 },
      d: { code: "KeyD", vk: 68 },
      a: { code: "KeyA", vk: 65 },
      w: { code: "KeyW", vk: 87 },
      s: { code: "KeyS", vk: 83 },
    };
    const info = map[key] || { code: code || key, vk: windowsVirtualKeyCode || 0 };
    await this.send("Input.dispatchKeyEvent", {
      type: "keyDown",
      key,
      code: info.code,
      windowsVirtualKeyCode: info.vk,
      nativeVirtualKeyCode: info.vk,
    });
    await sleep(30);
  }
  async keyUp(key) {
    const map = {
      d: { code: "KeyD", vk: 68 },
      a: { code: "KeyA", vk: 65 },
      w: { code: "KeyW", vk: 87 },
      s: { code: "KeyS", vk: 83 },
      ArrowRight: { code: "ArrowRight", vk: 39 },
      ArrowLeft: { code: "ArrowLeft", vk: 37 },
      ArrowUp: { code: "ArrowUp", vk: 38 },
      ArrowDown: { code: "ArrowDown", vk: 40 },
    };
    const info = map[key] || { code: key, vk: 0 };
    await this.send("Input.dispatchKeyEvent", {
      type: "keyUp",
      key,
      code: info.code,
      windowsVirtualKeyCode: info.vk,
      nativeVirtualKeyCode: info.vk,
    });
  }
  async screenshot(filePath) {
    const res = await this.send("Page.captureScreenshot", { format: "png", fromSurface: true });
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, Buffer.from(res.data, "base64"));
    return filePath;
  }
}
