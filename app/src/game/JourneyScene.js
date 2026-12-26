import Phaser from "phaser";
import { bridge } from "./bridge.js";
import { STATION_META, WORLD, ROUTE_BASE } from "./stationMeta.js";

const FONT =
  '-apple-system, BlinkMacSystemFont, "PingFang HK", "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif';

function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ADD = Phaser.BlendModes.ADD;

export default class JourneyScene extends Phaser.Scene {
  constructor() {
    super({ key: "Journey" });
  }

  init() {
    this.mode = "landing";
    this.currentKey = null;
    this.visited = new Set();
    this.activeKeys = ROUTE_BASE.slice();
    this.cardOpen = false;
    this.reducedMotion = false;
    this.stationObjs = {};
    this.pathG = null;
    this.player = null;
    this.playerBody = null;
    this.trail = null;
    this.burstEmitter = null;
    this.rainEmitter = null;
    this.orbiters = [];
    this.fogList = [];
    this.keys = null;
    this.autoTargetKey = null;
    this.pointerTarget = null;
    this.movingToPointer = false;
    this.reachArmed = true;
    this.speed = 235;
    this.dpr = 1;
    this.uiZoom = 1;
    this.finished = false;
  }

  create() {
    this.reducedMotion = !!bridge.reducedMotion;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.uiZoom = window.innerWidth < 600 ? 1.22 : 1;

    this.createTextures();
    this.buildSky();
    this.buildTwinkles();
    this.buildFog();
    this.buildPath();
    this.buildStations();
    this.buildPlayer();
    this.buildEmitters();
    this.setupCamera();
    this.setupInput();
    this.setupResize();

    bridge.scene = this;
    this.setWorld({ currentKey: null, visitedKeys: [], activeKeys: ROUTE_BASE.slice() });
    this.setMode("landing");

    // 測試 / 除錯用（唔影響正常遊玩）
    try {
      window.__GEAR_GAME__ = {
        scene: this,
        getPlayer: () => (this.player ? { x: this.player.x, y: this.player.y } : null),
        getCurrentKey: () => this.currentKey,
        getMode: () => this.mode,
        isCardOpen: () => this.cardOpen,
      };
    } catch (e) {
      /* ignore */
    }
    if (bridge.handlers.onReady) {
      try {
        bridge.handlers.onReady();
      } catch (e) {
        /* ignore */
      }
    }
  }

  /* ---------------------------------------------------------------- textures */

  createTextures() {
    if (!this.textures.exists("glow")) {
      const tex = this.textures.createCanvas("glow", 256, 256);
      const ctx = tex.getContext();
      const grd = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
      grd.addColorStop(0, "rgba(255,255,255,1)");
      grd.addColorStop(0.22, "rgba(255,255,255,0.62)");
      grd.addColorStop(0.52, "rgba(255,255,255,0.2)");
      grd.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, 256, 256);
      tex.refresh();
    }
    if (!this.textures.exists("mote")) {
      const tex = this.textures.createCanvas("mote", 32, 32);
      const ctx = tex.getContext();
      const grd = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
      grd.addColorStop(0, "rgba(255,255,255,1)");
      grd.addColorStop(0.4, "rgba(255,255,255,0.7)");
      grd.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, 32, 32);
      tex.refresh();
    }
    if (!this.textures.exists("fog")) {
      const tex = this.textures.createCanvas("fog", 512, 512);
      const ctx = tex.getContext();
      const grd = ctx.createRadialGradient(256, 256, 0, 256, 256, 256);
      grd.addColorStop(0, "rgba(255,255,255,0.55)");
      grd.addColorStop(0.45, "rgba(255,255,255,0.24)");
      grd.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, 512, 512);
      tex.refresh();
    }
    if (!this.textures.exists("sky")) {
      const W = WORLD.width;
      const H = WORLD.height;
      const tex = this.textures.createCanvas("sky", W, H);
      const ctx = tex.getContext();
      const grd = ctx.createLinearGradient(0, 0, 0, H);
      grd.addColorStop(0, "#061217");
      grd.addColorStop(0.42, "#0b2027");
      grd.addColorStop(0.78, "#102c34");
      grd.addColorStop(1, "#173840");
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, W, H);
      // 星雲 / 極光感
      const clouds = [
        [420, 360, 620, "rgba(14,92,79,0.30)"],
        [1900, 420, 700, "rgba(26,88,96,0.26)"],
        [1280, 1180, 760, "rgba(154,74,31,0.14)"],
        [760, 980, 560, "rgba(14,92,79,0.16)"],
        [2060, 1230, 620, "rgba(122,95,168,0.12)"],
      ];
      clouds.forEach(function (c) {
        const g2 = ctx.createRadialGradient(c[0], c[1], 0, c[0], c[1], c[2]);
        g2.addColorStop(0, c[3]);
        g2.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g2;
        ctx.fillRect(0, 0, W, H);
      });
      // 星星
      const rnd = mulberry32(7919);
      for (let i = 0; i < 420; i++) {
        const x = rnd() * W;
        const y = rnd() * H * 0.86;
        const r = 0.5 + rnd() * 1.5;
        const a = 0.25 + rnd() * 0.65;
        const warm = rnd() > 0.78;
        ctx.fillStyle = warm ? "rgba(255,226,180," + a.toFixed(2) + ")" : "rgba(220,238,240," + a.toFixed(2) + ")";
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      // 幾粒大星光
      for (let i = 0; i < 14; i++) {
        const x = rnd() * W;
        const y = rnd() * H * 0.6 + 40;
        const g3 = ctx.createRadialGradient(x, y, 0, x, y, 16);
        g3.addColorStop(0, "rgba(255,244,220,0.55)");
        g3.addColorStop(1, "rgba(255,244,220,0)");
        ctx.fillStyle = g3;
        ctx.fillRect(x - 16, y - 16, 32, 32);
      }
      tex.refresh();
    }
  }

  buildSky() {
    this.add.image(0, 0, "sky").setOrigin(0, 0).setDepth(-100);
  }

  buildTwinkles() {
    if (this.reducedMotion) return;
    const rnd = mulberry32(4242);
    for (let i = 0; i < 22; i++) {
      const x = 60 + rnd() * (WORLD.width - 120);
      const y = 40 + rnd() * (WORLD.height * 0.7);
      const img = this.add
        .image(x, y, "glow")
        .setDepth(-90)
        .setScale(0.05 + rnd() * 0.06)
        .setTint(rnd() > 0.5 ? 0xfff2d8 : 0xbfe3de)
        .setAlpha(0.15 + rnd() * 0.35)
        .setBlendMode(ADD);
      this.tweens.add({
        targets: img,
        alpha: 0.05,
        duration: 1400 + rnd() * 2600,
        yoyo: true,
        repeat: -1,
        delay: rnd() * 2400,
        ease: "Sine.easeInOut",
      });
    }
  }

  buildFog() {
    const rnd = mulberry32(1337);
    for (let i = 0; i < 7; i++) {
      const x = 120 + rnd() * (WORLD.width - 240);
      const y = 140 + rnd() * (WORLD.height - 280);
      const img = this.add
        .image(x, y, "fog")
        .setDepth(-70)
        .setScale(1.2 + rnd() * 1.6)
        .setTint(rnd() > 0.5 ? 0x9ed3cd : 0xf0d6b4)
        .setAlpha(0.045 + rnd() * 0.05)
        .setBlendMode(ADD);
      img._baseX = x;
      img._baseY = y;
      img._phase = rnd() * Math.PI * 2;
      img._amp = 30 + rnd() * 50;
      this.fogList.push(img);
    }
  }

  /* ------------------------------------------------------------------- path */

  buildPath() {
    this.pathG = this.add.graphics().setDepth(-40);
  }

  redrawPath() {
    const g = this.pathG;
    if (!g) return;
    g.clear();
    const keys = this.activeKeys.filter(function (k) {
      return !!STATION_META[k];
    });
    if (keys.length < 2) return;
    const pts = keys.map(function (k) {
      return new Phaser.Math.Vector2(STATION_META[k].x, STATION_META[k].y + 10);
    });
    const spline = new Phaser.Curves.Spline(pts);
    const samples = spline.getPoints(220);
    g.lineStyle(2, 0x9fd8cc, 0.13);
    g.strokePoints(samples, false, false);
    for (let i = 0; i < samples.length; i += 5) {
      const p = samples[i];
      g.fillStyle(0xfff1cf, 0.18);
      g.fillCircle(p.x, p.y, 2.1);
    }
    const idxs = pts.map(function (pos) {
      let best = 0;
      let bd = Infinity;
      samples.forEach(function (p, i) {
        const d = p.distance(pos);
        if (d < bd) {
          bd = d;
          best = i;
        }
      });
      return best;
    });
    const self = this;
    for (let i = 0; i < keys.length - 1; i++) {
      const a = keys[i];
      const b = keys[i + 1];
      const traversed = self.visited.has(a) && (self.visited.has(b) || b === self.currentKey);
      if (traversed) {
        const s0 = Math.min(idxs[i], idxs[i + 1]);
        const s1 = Math.max(idxs[i], idxs[i + 1]);
        const seg = samples.slice(s0, s1 + 1);
        g.lineStyle(3.5, 0xffd58a, 0.4);
        g.strokePoints(seg, false, false);
        g.fillStyle(0xffe6b0, 0.55);
        for (let k = 0; k < seg.length; k += 12) g.fillCircle(seg[k].x, seg[k].y, 2.4);
      }
    }
  }

  /* --------------------------------------------------------------- stations */

  buildStations() {
    const self = this;
    Object.keys(STATION_META).forEach(function (key) {
      self.buildStation(STATION_META[key]);
    });
  }

  buildStation(meta) {
    const self = this;
    const container = this.add.container(meta.x, meta.y).setDepth(10 + Math.round(meta.y / 40));
    const island = this.add.graphics();
    this.drawIsland(island, meta.r, meta.key);
    container.add(island);

    const glow = this.add
      .image(0, -26, "glow")
      .setTint(meta.glow)
      .setAlpha(0.14)
      .setScale((meta.r * 2.7) / 256)
      .setBlendMode(ADD);
    container.add(glow);

    const lm = this.add.container(0, 0);
    container.add(lm);
    this.drawLandmark(meta, lm, container);

    // beacon ring（當前站脈動光環）
    const beacon = this.add.container(0, 6);
    const ring1 = this.add.graphics();
    ring1.lineStyle(3, 0xffd58a, 0.9);
    ring1.strokeEllipse(0, 0, meta.r * 1.82, meta.r * 1.0);
    const ring2 = this.add.graphics();
    ring2.lineStyle(1.6, 0xffe9bd, 0.5);
    ring2.strokeEllipse(0, 0, meta.r * 2.04, meta.r * 1.14);
    beacon.add([ring2, ring1]);
    beacon.setVisible(false);
    container.add(beacon);

    // 完成標記：國旗 + 星
    const done = this.add.container(0, 0);
    const flag = this.add.graphics();
    const fx = meta.r * 0.62;
    const fy = -meta.r * 0.16;
    flag.lineStyle(2, 0xf4efe4, 0.85);
    flag.lineBetween(fx, fy, fx, fy - 26);
    flag.fillStyle(0xffd58a, 0.95);
    flag.fillPoints(
      [
        { x: fx, y: fy - 26 },
        { x: fx + 15, y: fy - 21 },
        { x: fx, y: fy - 15 },
      ],
      true
    );
    const star = this.add.graphics();
    this.drawStar(star, meta.r * 0.42, -meta.labelY * 0.62, 5, 7.5, 3.2, 0xffe2a0, 0.95);
    done.add([flag, star]);
    done.setVisible(false);
    container.add(done);

    // 標籤
    const label = this.add.container(0, meta.labelY);
    const txt = this.add
      .text(0, 0, meta.name, {
        fontFamily: FONT,
        fontSize: "15px",
        color: "#9fbbb5",
        fontStyle: "bold",
      })
      .setOrigin(0.5);
    txt.setResolution(2);
    const padX = 13;
    const padY = 6;
    const w = Math.ceil(txt.width) + padX * 2;
    const h = Math.ceil(txt.height) + padY * 2;
    const bg = this.add.graphics();
    label.add([bg, txt]);
    label._bg = bg;
    label._txt = txt;
    label._w = w;
    label._h = h;
    label._interactive = false;
    label.setSize(w, h);
    label.setInteractive(new Phaser.Geom.Rectangle(-w / 2, -h / 2, w, h), Phaser.Geom.Rectangle.Contains);
    if (label.input) label.input.cursor = "pointer";
    const key = meta.key;
    label.on("pointerover", function () {
      if (label._interactive) label.setScale(1.05);
    });
    label.on("pointerout", function () {
      label.setScale(1);
    });
    label.on("pointerdown", function (pointer, lx, ly, event) {
      // Phaser 會喺 window 收到 DOM overlay（HUD／對話卡）嘅 mousedown，呢度只接受真正喺 canvas 上嘅點擊
      if (pointer && pointer.downElement && pointer.downElement !== self.game.canvas) return;
      if (event && event.stopPropagation) event.stopPropagation();
      self.handleStationClick(key);
    });
    container.add(label);

    this.stationObjs[meta.key] = { meta, container, island, glow, lm, beacon, done, label, beaconTween: null };
  }

  drawIsland(g, r, seedKey) {
    let seed = 0;
    for (let i = 0; i < seedKey.length; i++) seed = (seed * 31 + seedKey.charCodeAt(i)) | 0;
    const rnd = mulberry32(seed + 99);
    // 浮島底部岩石
    g.fillStyle(0x071418, 1);
    g.fillPoints(
      [
        { x: -r * 0.82, y: r * 0.12 },
        { x: -r * 0.62, y: r * 0.42 },
        { x: -r * 0.28, y: r * 0.66 },
        { x: 0, y: r * 0.84 },
        { x: r * 0.24, y: r * 0.64 },
        { x: r * 0.58, y: r * 0.44 },
        { x: r * 0.84, y: r * 0.14 },
      ],
      true
    );
    g.fillStyle(0x10262b, 1);
    g.fillPoints(
      [
        { x: -r * 0.66, y: r * 0.18 },
        { x: -r * 0.4, y: r * 0.46 },
        { x: 0, y: r * 0.62 },
        { x: r * 0.34, y: r * 0.44 },
        { x: r * 0.68, y: r * 0.18 },
      ],
      true
    );
    // 島面
    g.fillStyle(0x14322e, 1);
    g.fillEllipse(0, 0, r * 2, r * 0.62);
    g.fillStyle(0x204740, 1);
    g.fillEllipse(0, -5, r * 1.72, r * 0.5);
    g.lineStyle(2, 0x54877c, 0.5);
    g.strokeEllipse(0, 0, r * 2, r * 0.62);
    // 上緣反光
    g.lineStyle(1.5, 0xa4d2c1, 0.24);
    g.beginPath();
    g.arc(0, 0, r * 0.9, Math.PI * 1.08, Math.PI * 1.92);
    g.strokePath();
    // 草地斑塊
    for (let i = 0; i < 11; i++) {
      const a = rnd() * Math.PI * 2;
      const rr = 0.3 + rnd() * 0.55;
      const px = Math.cos(a) * r * 0.78 * rr;
      const py = Math.sin(a) * r * 0.28 * rr;
      g.fillStyle(i % 2 ? 0x36685a : 0x285149, 0.6);
      g.fillEllipse(px, py, 10 + rnd() * 16, 3.5 + rnd() * 4.5);
    }
    // 垂根
    g.lineStyle(1.4, 0x2a5147, 0.5);
    for (let i = 0; i < 4; i++) {
      const px = (-0.5 + i * 0.33) * r;
      g.lineBetween(px, r * 0.28, px + (rnd() - 0.5) * 12, r * 0.48 + rnd() * r * 0.16);
    }
  }

  crystal(g, x, baseY, w, h, color, light) {
    const poly = [
      { x: x, y: baseY - h },
      { x: x + w, y: baseY - h * 0.3 },
      { x: x + w * 0.72, y: baseY },
      { x: x - w * 0.72, y: baseY },
      { x: x - w, y: baseY - h * 0.3 },
    ];
    g.fillStyle(color, 0.8);
    g.fillPoints(poly, true);
    g.lineStyle(1.4, light, 0.72);
    g.strokePoints(poly, true, true);
    g.lineStyle(1, light, 0.3);
    g.lineBetween(x, baseY - h, x, baseY);
    g.lineBetween(x, baseY - h, x + w * 0.72, baseY);
    g.lineBetween(x, baseY - h, x - w * 0.72, baseY);
  }

  pillar(g, x, baseY, w, h, color, light) {
    g.fillStyle(color, 0.8);
    g.fillPoints(
      [
        { x: x - w * 0.5, y: baseY - h * 0.9 },
        { x: x, y: baseY - h },
        { x: x + w * 0.5, y: baseY - h * 0.9 },
        { x: x + w * 0.5, y: baseY - 3 },
        { x: x - w * 0.5, y: baseY - 3 },
      ],
      true
    );
    g.lineStyle(1.4, light, 0.65);
    g.strokePoints(
      [
        { x: x - w * 0.5, y: baseY - h * 0.9 },
        { x: x, y: baseY - h },
        { x: x + w * 0.5, y: baseY - h * 0.9 },
        { x: x + w * 0.5, y: baseY - 3 },
        { x: x - w * 0.5, y: baseY - 3 },
      ],
      true,
      true
    );
    g.lineStyle(1, light, 0.28);
    g.lineBetween(x, baseY - h, x, baseY - 4);
  }

  drawStar(g, cx, cy, points, outer, inner, color, alpha) {
    const pts = [];
    for (let i = 0; i < points * 2; i++) {
      const rad = i % 2 === 0 ? outer : inner;
      const ang = (Math.PI / points) * i - Math.PI / 2;
      pts.push({ x: cx + Math.cos(ang) * rad, y: cy + Math.sin(ang) * rad });
    }
    g.fillStyle(color, alpha == null ? 1 : alpha);
    g.fillPoints(pts, true);
  }

  drawLandmark(meta, lm, stationContainer) {
    const g = this.add.graphics();
    lm.add(g);
    const key = meta.key;
    const color = meta.color;
    const self = this;

    if (key === "why") {
      // 目的之泉：水池 + 漣漪 + 中央泉眼
      g.fillStyle(0x0c292e, 1);
      g.fillEllipse(0, 2, 126, 58);
      g.fillStyle(0x1a4f52, 1);
      g.fillEllipse(0, 0, 110, 46);
      g.lineStyle(2, 0x6fc9bd, 0.55);
      g.strokeEllipse(0, 0, 126, 58);
      g.fillStyle(0x2a5a55, 1);
      g.fillEllipse(0, 0, 34, 16);
      g.fillStyle(0x3f7a70, 1);
      g.fillRect(-6, -26, 12, 26);
      g.fillStyle(0x77d6c6, 1);
      g.fillEllipse(0, -28, 22, 8);
      const orb = this.add.image(0, -36, "glow").setTint(0x9ff0e2).setAlpha(0.75).setScale(0.32).setBlendMode(ADD);
      lm.add(orb);
      this.pulseAlpha(orb, 0.5, 0.8, 2200);
      for (let i = 0; i < 3; i++) {
        const ring = this.add.graphics();
        ring.lineStyle(2, 0x8fdfd2, 0.55);
        ring.strokeEllipse(0, 2, 70, 30);
        lm.add(ring);
        if (!this.reducedMotion) {
          ring.setAlpha(0).setScale(0.45);
          this.tweens.add({
            targets: ring,
            scale: { from: 0.45, to: 1.95 },
            alpha: { from: 0.55, to: 0 },
            duration: 3000,
            repeat: -1,
            delay: i * 1000,
            ease: "Sine.easeOut",
          });
        } else if (i === 0) {
          ring.setAlpha(0.32).setScale(1.25);
        } else {
          ring.setAlpha(0);
        }
      }
      // 小荷葉
      g.fillStyle(0x3f7a6a, 0.85);
      g.fillEllipse(-42, 8, 14, 6);
      g.fillEllipse(40, -4, 11, 5);
      return;
    }

    if (key === "now") {
      // 現況之境：鏡湖 + 燈柱 + 倒影
      g.fillStyle(0x0a242b, 1);
      g.fillEllipse(0, 2, 134, 62);
      g.fillStyle(0x14414d, 1);
      g.fillEllipse(0, 0, 118, 50);
      g.lineStyle(2, 0x7fb7c6, 0.5);
      g.strokeEllipse(0, 0, 134, 62);
      g.fillStyle(0x9fd7e4, 0.12);
      g.fillEllipse(0, -2, 74, 26);
      [-56, 56].forEach(function (x) {
        g.fillStyle(0x17363a, 1);
        g.fillRect(x - 2, -46, 4, 50);
        g.fillStyle(0x27504f, 1);
        g.fillEllipse(x, -48, 16, 7);
        const lg = self.add.image(x, -52, "glow").setTint(0xffd48a).setAlpha(0.55).setScale(0.24).setBlendMode(ADD);
        lm.add(lg);
        self.pulseAlpha(lg, 0.42, 0.68, 2600);
      });
      for (let i = 0; i < 3; i++) {
        const sh = this.add.graphics();
        sh.lineStyle(1.6, 0xbfe6f0, 0.4);
        sh.strokeEllipse(0, -2 + i * 7 - 6, 54 - i * 10, 12);
        lm.add(sh);
        if (!this.reducedMotion) {
          this.tweens.add({
            targets: sh,
            alpha: { from: 0.15, to: 0.5 },
            duration: 1800 + i * 500,
            yoyo: true,
            repeat: -1,
            ease: "Sine.easeInOut",
            delay: i * 400,
          });
        } else {
          sh.setAlpha(0.22);
        }
      }
      const orb = this.add.image(0, -10, "glow").setTint(0x9fd7e4).setAlpha(0.35).setScale(0.36).setBlendMode(ADD);
      lm.add(orb);
      return;
    }

    if (key === "reflect") {
      // 目的整理：石陣 + 迴響水晶 + 軌道光點
      g.fillStyle(0x162c33, 0.9);
      g.fillEllipse(0, 4, 108, 40);
      g.lineStyle(1.6, 0xbfa8de, 0.35);
      g.strokeEllipse(0, 2, 86, 30);
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI * 2 * i) / 6 + 0.3;
        const px = Math.cos(a) * 54;
        const py = Math.sin(a) * 20 + 2;
        g.fillStyle(0x35505a, 0.95);
        g.fillRoundedRect(px - 5, py - 22, 10, 24, 3);
        g.fillStyle(0xb9a7d6, 0.28);
        g.fillRect(px - 3, py - 20, 2, 18);
      }
      const crystalC = this.add.container(0, -34);
      const cg = this.add.graphics();
      cg.fillStyle(0xd9c8f0, 0.82);
      cg.fillPoints(
        [
          { x: 0, y: -28 },
          { x: 15, y: 4 },
          { x: 0, y: 30 },
          { x: -15, y: 4 },
        ],
        true
      );
      cg.lineStyle(1.6, 0xf1e6ff, 0.75);
      cg.strokePoints(
        [
          { x: 0, y: -28 },
          { x: 15, y: 4 },
          { x: 0, y: 30 },
          { x: -15, y: 4 },
        ],
        true,
        true
      );
      cg.lineStyle(1, 0xf1e6ff, 0.4);
      cg.lineBetween(0, -28, 0, 30);
      crystalC.add(cg);
      lm.add(crystalC);
      const glow = this.add.image(0, -34, "glow").setTint(0xc9b3e0).setAlpha(0.5).setScale(0.42).setBlendMode(ADD);
      lm.add(glow);
      this.pulseAlpha(glow, 0.35, 0.58, 2400);
      if (!this.reducedMotion) {
        this.tweens.add({
          targets: crystalC,
          y: -40,
          duration: 2200,
          yoyo: true,
          repeat: -1,
          ease: "Sine.easeInOut",
        });
      }
      const orbitRing = this.add.graphics();
      orbitRing.lineStyle(1.4, 0xbfa8de, 0.35);
      orbitRing.strokeEllipse(0, -34, 104, 36);
      lm.add(orbitRing);
      for (let i = 0; i < 2; i++) {
        const mote = this.add.image(0, -34, "glow").setTint(0xe7d6ff).setAlpha(0.75).setScale(0.1).setBlendMode(ADD);
        lm.add(mote);
        this.orbiters.push({ img: mote, cx: 0, cy: -34, rx: 52, ry: 18, phase: i * Math.PI, speed: 0.00022 });
      }
      return;
    }

    if (key === "G" || key === "E" || key === "A" || key === "R") {
      // 四角度水晶塔：各有性格
      g.fillStyle(0x18322e, 1);
      g.fillEllipse(0, 4, 98, 32);
      g.lineStyle(1.5, color, 0.35);
      g.strokeEllipse(0, 4, 98, 32);
      const light = 0xfff6e0;
      if (key === "G") {
        this.crystal(g, 0, 4, 22, 122, color, light);
        this.crystal(g, -31, 4, 14, 68, color, light);
        this.crystal(g, 31, 4, 14, 86, color, light);
        const tip = this.add.image(0, -122, "glow").setTint(0xffe0a0).setAlpha(0.62).setScale(0.42).setBlendMode(ADD);
        lm.add(tip);
        this.pulseAlpha(tip, 0.42, 0.68, 2300);
        const floatGem = this.add.graphics();
        floatGem.fillStyle(0xffe9bd, 0.9);
        floatGem.fillPoints(
          [
            { x: 0, y: -146 },
            { x: 7, y: -138 },
            { x: 0, y: -130 },
            { x: -7, y: -138 },
          ],
          true
        );
        lm.add(floatGem);
        if (!this.reducedMotion) {
          this.tweens.add({ targets: floatGem, y: -6, duration: 2000, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
        }
      } else if (key === "E") {
        this.pillar(g, -30, 4, 17, 78, color, light);
        this.pillar(g, 0, 4, 20, 114, color, light);
        this.pillar(g, 30, 4, 17, 90, color, light);
        g.lineStyle(2, light, 0.35);
        g.lineBetween(-38, -38, 38, -38);
        const tip = this.add.image(0, -116, "glow").setTint(0xa7eddc).setAlpha(0.55).setScale(0.4).setBlendMode(ADD);
        lm.add(tip);
        this.pulseAlpha(tip, 0.36, 0.62, 2500);
      } else if (key === "A") {
        this.crystal(g, 0, 4, 20, 108, color, light);
        this.crystal(g, -27, 4, 11, 54, color, light);
        const halo = this.add.graphics();
        halo.lineStyle(2.2, 0xffd9c4, 0.7);
        halo.strokeEllipse(0, -58, 92, 30);
        lm.add(halo);
        if (!this.reducedMotion) {
          this.tweens.add({ targets: halo, scaleX: 1.08, scaleY: 0.94, duration: 2600, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
        }
        const orb = this.add.image(0, -124, "glow").setTint(0xffc6a6).setAlpha(0.68).setScale(0.36).setBlendMode(ADD);
        lm.add(orb);
        this.pulseAlpha(orb, 0.45, 0.72, 2100);
      } else {
        // R：階梯 + 循環環
        g.fillStyle(color, 0.7);
        g.fillRoundedRect(-42, -8, 84, 14, 4);
        g.fillRoundedRect(-30, -24, 60, 14, 4);
        g.fillRoundedRect(-18, -40, 36, 14, 4);
        g.lineStyle(1.2, light, 0.45);
        g.strokeRoundedRect(-42, -8, 84, 14, 4);
        g.strokeRoundedRect(-30, -24, 60, 14, 4);
        g.strokeRoundedRect(-18, -40, 36, 14, 4);
        this.crystal(g, 0, -42, 11, 48, color, light);
        for (let i = 0; i < 2; i++) {
          const ring = this.add.graphics();
          ring.lineStyle(1.8, 0xd9dbff, 0.55 - i * 0.18);
          ring.strokeEllipse(0, -98 - i * 14, 66 - i * 16, 22 - i * 5);
          lm.add(ring);
          if (!this.reducedMotion) {
            this.tweens.add({
              targets: ring,
              scaleX: 1.12,
              scaleY: 0.9,
              duration: 2400 + i * 500,
              yoyo: true,
              repeat: -1,
              ease: "Sine.easeInOut",
            });
          }
        }
        const orb = this.add.image(0, -96, "glow").setTint(0xc9ccff).setAlpha(0.55).setScale(0.32).setBlendMode(ADD);
        lm.add(orb);
        this.pulseAlpha(orb, 0.38, 0.64, 2300);
      }
      return;
    }

    if (key === "bg") {
      // 身份之門：拱門 + 傳送光
      g.fillStyle(0x143238, 1);
      g.fillRoundedRect(-54, -6, 108, 14, 5);
      g.fillStyle(0x1f4748, 1);
      g.fillEllipse(0, 4, 112, 34);
      [-34, 34].forEach(function (x) {
        g.fillStyle(0x2c5b58, 1);
        g.fillRoundedRect(x - 8, -86, 16, 90, 4);
        g.fillStyle(0x4f8c85, 0.5);
        g.fillRect(x - 5, -82, 3, 80);
      });
      g.lineStyle(11, 0x2c5b58, 1);
      g.beginPath();
      g.arc(0, -86, 34, Math.PI, 0);
      g.strokePath();
      g.lineStyle(2, 0x74b9ae, 0.4);
      g.beginPath();
      g.arc(0, -86, 40, Math.PI, 0);
      g.strokePath();
      const portal = this.add.image(0, -46, "glow").setTint(0x9fe8d8).setAlpha(0.45).setScale(0.52).setBlendMode(ADD);
      lm.add(portal);
      this.pulseAlpha(portal, 0.32, 0.58, 2600);
      g.fillStyle(0x8fd6c6, 0.1);
      g.fillEllipse(0, -46, 56, 78);
      return;
    }

    if (key === "founder") {
      // 創業者花園：花樹 + 小燈 + 花
      g.fillStyle(0x22453b, 1);
      g.fillEllipse(0, 2, 122, 46);
      g.lineStyle(1.5, 0x4e7c68, 0.36);
      g.strokeEllipse(0, 2, 122, 46);
      const trees = [
        [-36, -4, 0.9],
        [4, -8, 1.12],
        [40, 0, 0.82],
      ];
      trees.forEach(function (t, idx) {
        const tx = t[0];
        const ty = t[1];
        const s = t[2];
        g.fillStyle(0x4a3626, 1);
        g.fillRect(tx - 3, ty - 40 * s, 6, 42 * s);
        g.fillStyle(0x2f5f4a, 1);
        g.fillCircle(tx, ty - 48 * s, 23 * s);
        g.fillStyle(0x3f7a5c, 0.92);
        g.fillCircle(tx - 5 * s, ty - 55 * s, 16 * s);
        const rnd = mulberry32(500 + idx * 17);
        for (let i = 0; i < 5; i++) {
          const a = rnd() * Math.PI * 2;
          const rr = rnd() * 16 * s;
          g.fillStyle(i % 2 ? 0xf4c2b8 : 0xf7d9a8, 0.92);
          g.fillCircle(tx + Math.cos(a) * rr, ty - 48 * s + Math.sin(a) * rr * 0.8, 2.6 + rnd() * 1.6);
        }
        const tg = self.add.image(tx, ty - 52 * s, "glow").setTint(0xffd2c2).setAlpha(0.28).setScale(0.22).setBlendMode(ADD);
        lm.add(tg);
      });
      // 小燈柱
      g.fillStyle(0x2e4c3e, 1);
      g.fillRect(-2, 2, 4, 20);
      const lantern = this.add.image(0, 0, "glow").setTint(0xffd48a).setAlpha(0.62).setScale(0.24).setBlendMode(ADD);
      lm.add(lantern);
      this.pulseAlpha(lantern, 0.42, 0.7, 2200);
      // 小花
      for (let i = 0; i < 7; i++) {
        const a = i * 1.9;
        g.fillStyle(i % 2 ? 0xf4c2b8 : 0xffe9bd, 0.85);
        g.fillCircle(Math.cos(a) * 46, 8 + Math.sin(a) * 12, 2.4);
      }
      return;
    }

    if (key === "report") {
      // 報告殿堂：台階 + 柱 + 三角頂 + 星 + 光柱
      g.fillStyle(0x243d38, 1);
      g.fillEllipse(0, 4, 176, 54);
      g.fillStyle(0x2a4a42, 1);
      g.fillRoundedRect(-92, -8, 184, 14, 4);
      g.fillStyle(0x35594f, 1);
      g.fillRoundedRect(-76, -20, 152, 13, 4);
      g.fillStyle(0x426b5e, 1);
      g.fillRoundedRect(-60, -32, 120, 13, 4);
      [-42, -14, 14, 42].forEach(function (x) {
        g.fillStyle(0xd9c9a4, 0.78);
        g.fillRect(x - 5, -102, 10, 72);
        g.fillStyle(0xf1e3c2, 0.9);
        g.fillRect(x - 7, -106, 14, 6);
        g.fillRect(x - 7, -36, 14, 6);
      });
      // 屋頂
      g.fillStyle(0x4a6f63, 0.96);
      g.fillTriangle(-68, -106, 68, -106, 0, -146);
      g.lineStyle(1.6, 0xf0dcae, 0.55);
      g.strokeTriangle(-68, -106, 68, -106, 0, -146);
      const inner = this.add.image(0, -68, "glow").setTint(0xffd992).setAlpha(0.5).setScale(0.72).setBlendMode(ADD);
      lm.add(inner);
      this.pulseAlpha(inner, 0.36, 0.6, 2800);
      // 頂星
      const star = this.add.graphics();
      this.drawStar(star, 0, -160, 5, 13, 5.5, 0xffe2a0, 0.96);
      lm.add(star);
      if (!this.reducedMotion) {
        this.tweens.add({ targets: star, angle: 8, duration: 3600, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
      }
      // 光柱
      const beam = this.add.image(0, -150, "glow").setTint(0xffe4ae).setAlpha(0.2).setScale(0.55, 1.45).setBlendMode(ADD);
      lm.add(beam);
      this.pulseAlpha(beam, 0.14, 0.26, 3200);
      return;
    }
  }

  pulseAlpha(target, from, to, duration) {
    if (this.reducedMotion) {
      target.setAlpha((from + to) / 2);
      return;
    }
    target.setAlpha(to);
    this.tweens.add({
      targets: target,
      alpha: from,
      duration,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });
  }

  /* ----------------------------------------------------------------- player */

  buildPlayer() {
    const start = STATION_META.why;
    const p = this.add.container(start.x, start.y + 28).setDepth(120);
    const shadow = this.add.ellipse(0, 19, 36, 12, 0x000000, 0.32);
    const glow = this.add.image(0, -10, "glow").setTint(0xffc46a).setAlpha(0.55).setScale(0.48).setBlendMode(ADD);
    const body = this.add.container(0, 0);
    const g = this.add.graphics();
    // 小腳
    g.fillStyle(0xf0b96b, 1);
    g.fillEllipse(-8, 4, 10, 6);
    g.fillEllipse(8, 4, 10, 6);
    // 圓身
    g.fillStyle(0xffe8bd, 1);
    g.fillCircle(0, -12, 17);
    g.fillStyle(0xf7c982, 0.9);
    g.fillEllipse(0, 0, 26, 13);
    g.fillStyle(0xfff4dc, 0.9);
    g.fillEllipse(-5, -21, 12, 8);
    g.lineStyle(2, 0x8a5a2b, 0.6);
    g.strokeCircle(0, -12, 17);
    // 頭頂小葉
    g.lineStyle(2.4, 0x3f8f7d, 1);
    g.lineBetween(0, -28, 1, -36);
    g.fillStyle(0x5fb5a2, 1);
    g.fillEllipse(-4, -38, 10, 6);
    g.fillEllipse(6, -38, 10, 6);
    // 眼仔
    g.fillStyle(0x2a1c0f, 1);
    g.fillCircle(-6, -13, 2.6);
    g.fillCircle(6, -13, 2.6);
    g.fillStyle(0xffffff, 0.92);
    g.fillCircle(-5.2, -14, 0.9);
    g.fillCircle(6.8, -14, 0.9);
    // 微笑
    g.lineStyle(1.5, 0x7a4a1f, 0.8);
    g.beginPath();
    g.arc(0, -8, 4.5, Math.PI * 0.18, Math.PI * 0.82);
    g.strokePath();
    body.add(g);
    p.add([shadow, glow, body]);
    p.setVisible(false);
    this.player = p;
    this.playerBody = body;
    this.playerShadow = shadow;
    this.playerGlow = glow;
  }

  buildEmitters() {
    if (this.reducedMotion) return;
    this.trail = this.add
      .particles(0, 0, "mote", {
        follow: this.player,
        followOffset: { x: 0, y: -8 },
        lifespan: 520,
        speed: { min: 4, max: 16 },
        scale: { start: 0.42, end: 0.05 },
        alpha: { start: 0.45, end: 0 },
        frequency: 75,
        quantity: 1,
        tint: 0xffd48a,
        blendMode: ADD,
        emitting: false,
      })
      .setDepth(110);
    this.burstEmitter = this.add
      .particles(0, 0, "mote", {
        lifespan: 900,
        speed: { min: 45, max: 150 },
        gravityY: 30,
        scale: { start: 0.65, end: 0 },
        alpha: { start: 0.9, end: 0 },
        blendMode: ADD,
        emitting: false,
      })
      .setDepth(130);
    this.rainEmitter = this.add
      .particles(0, 0, "mote", {
        lifespan: 2800,
        speedY: { min: 30, max: 85 },
        speedX: { min: -18, max: 18 },
        gravityY: 26,
        scale: { start: 0.55, end: 0.1 },
        alpha: { start: 0.85, end: 0 },
        blendMode: ADD,
        emitting: false,
      })
      .setDepth(130);
  }

  /* ----------------------------------------------------------------- camera */

  setupCamera() {
    const cam = this.cameras.main;
    cam.setBounds(0, 0, WORLD.width, WORLD.height);
    cam.setBackgroundColor("#07141a");
    this.applyZoom();
    cam.centerOn(1200, 760);
  }

  applyZoom() {
    const cam = this.cameras.main;
    this.uiZoom = window.innerWidth < 600 ? 1.22 : 1;
    cam.setZoom(this.dpr * this.uiZoom);
  }

  // 打開對話卡時，鏡頭對準站點：手機推低少少令站點出現喺 bottom-sheet 上方；桌面將站點放喺卡片左邊
  focusPointFor(meta) {
    const w = window.innerWidth;
    if (w < 700) return { x: meta.x, y: meta.y + 195 };
    if (w >= 1180) return { x: meta.x + 400, y: meta.y - 20 };
    return { x: meta.x, y: meta.y - 20 };
  }

  startFollowPlayer() {
    const cam = this.cameras.main;
    if (!this.player) return;
    try {
      cam.panEffect.reset();
    } catch (e) {
      /* ignore */
    }
    cam.startFollow(this.player, true, 0.09, 0.09);
  }

  setupResize() {
    this._onResize = () => {
      try {
        const w = window.innerWidth;
        const h = window.innerHeight;
        this.dpr = Math.min(window.devicePixelRatio || 1, 2);
        this.scale.resize(Math.round(w * this.dpr), Math.round(h * this.dpr));
        this.applyZoom();
        const cam = this.cameras.main;
        cam.setBounds(0, 0, WORLD.width, WORLD.height);
        if (this.mode === "journey" && this.player) {
          if (this.cardOpen && this.currentKey && STATION_META[this.currentKey]) {
            const fp = this.focusPointFor(STATION_META[this.currentKey]);
            cam.centerOn(fp.x, fp.y);
          } else {
            cam.centerOn(this.player.x, this.player.y);
          }
        }
        const self = this;
        Object.keys(this.stationObjs).forEach(function (k) {
          self.updateStationVisual(k);
        });
      } catch (e) {
        /* ignore */
      }
    };
    window.addEventListener("resize", this._onResize);
    this.events.once("shutdown", () => {
      window.removeEventListener("resize", this._onResize);
    });
  }

  /* ------------------------------------------------------------------ input */

  setupInput() {
    if (this.input.keyboard) {
      this.keys = this.input.keyboard.addKeys({
        up: Phaser.Input.Keyboard.KeyCodes.UP,
        down: Phaser.Input.Keyboard.KeyCodes.DOWN,
        left: Phaser.Input.Keyboard.KeyCodes.LEFT,
        right: Phaser.Input.Keyboard.KeyCodes.RIGHT,
        W: Phaser.Input.Keyboard.KeyCodes.W,
        A: Phaser.Input.Keyboard.KeyCodes.A,
        S: Phaser.Input.Keyboard.KeyCodes.S,
        D: Phaser.Input.Keyboard.KeyCodes.D,
      });
    }
    this.input.mouse && this.input.mouse.disableContextMenu();

    const self = this;
    this.input.on("pointerdown", function (pointer, currentlyOver) {
      if (pointer && pointer.downElement && pointer.downElement !== self.game.canvas) return;
      if (self.mode !== "journey" || self.cardOpen) return;
      if (currentlyOver && currentlyOver.length) return;
      self.movingToPointer = true;
      self.autoTargetKey = null;
      self.setPointerTarget(pointer);
    });
    this.input.on("pointermove", function (pointer) {
      if (pointer && pointer.downElement && pointer.downElement !== self.game.canvas) return;
      if (!self.movingToPointer || !pointer.isDown) return;
      if (self.mode !== "journey" || self.cardOpen) return;
      self.setPointerTarget(pointer);
    });
    this.input.on("pointerup", function () {
      self.movingToPointer = false;
    });
    this.input.on("pointerupoutside", function () {
      self.movingToPointer = false;
    });
  }

  setPointerTarget(pointer) {
    try {
      const cam = this.cameras.main;
      const pos = pointer.positionToCamera(cam);
      if (!pos) return;
      this.pointerTarget = {
        x: Phaser.Math.Clamp(pos.x, 60, WORLD.width - 60),
        y: Phaser.Math.Clamp(pos.y, 80, WORLD.height - 60),
      };
    } catch (e) {
      /* ignore */
    }
  }

  handleStationClick(key) {
    if (this.mode !== "journey") return;
    const unlocked = key === this.currentKey || this.visited.has(key);
    if (!unlocked) {
      if (bridge.handlers.onLockedStation) bridge.handlers.onLockedStation(key);
      return;
    }
    if (bridge.handlers.onOpenStation) bridge.handlers.onOpenStation(key);
  }

  /* ------------------------------------------------------------------ state */

  setMode(mode) {
    this.mode = mode;
    const cam = this.cameras.main;
    if (mode === "landing") {
      this.cardOpen = false;
      this.autoTargetKey = null;
      this.pointerTarget = null;
      if (this.player) this.player.setVisible(false);
      if (this.trail) this.trail.emitting = false;
      cam.stopFollow();
      if (this.reducedMotion) cam.centerOn(1200, 760);
    } else if (mode === "journey") {
      if (this.player) this.player.setVisible(true);
      if (!this.cardOpen) this.startFollowPlayer();
    } else {
      this.cardOpen = false;
      this.autoTargetKey = null;
      this.pointerTarget = null;
      if (this.trail) this.trail.emitting = false;
      cam.stopFollow();
    }
    const self = this;
    Object.keys(this.stationObjs).forEach(function (k) {
      self.updateStationVisual(k);
    });
    this.redrawPath();
  }

  setWorld(data) {
    if (data.currentKey !== undefined) {
      const nk = data.currentKey || null;
      if (nk !== this.currentKey) {
        this.currentKey = nk;
      }
    }
    if (Array.isArray(data.visitedKeys)) this.visited = new Set(data.visitedKeys);
    if (Array.isArray(data.activeKeys) && data.activeKeys.length) {
      this.activeKeys = data.activeKeys.slice();
    }
    this.redrawPath();
    const self = this;
    Object.keys(this.stationObjs).forEach(function (k) {
      self.updateStationVisual(k);
    });
  }

  updateStationVisual(key) {
    const objs = this.stationObjs[key];
    if (!objs) return;
    const meta = objs.meta;
    const isCurrent = this.mode === "journey" && this.currentKey === key;
    const isVisited = this.visited.has(key);
    const unlocked = isCurrent || isVisited;
    const active = this.activeKeys.indexOf(key) >= 0;

    // beacon
    objs.beacon.setVisible(isCurrent);
    if (isCurrent && !this.reducedMotion) {
      if (!objs.beaconTween) {
        objs.beacon.setScale(1).setAlpha(1);
        objs.beaconTween = this.tweens.add({
          targets: objs.beacon,
          scaleX: { from: 0.95, to: 1.07 },
          scaleY: { from: 0.95, to: 1.07 },
          alpha: { from: 0.6, to: 1 },
          duration: 1500,
          yoyo: true,
          repeat: -1,
          ease: "Sine.easeInOut",
        });
      }
    } else if (objs.beaconTween) {
      objs.beaconTween.stop();
      objs.beaconTween = null;
      objs.beacon.setScale(1).setAlpha(1);
    }

    objs.done.setVisible(isVisited);
    objs.glow.setAlpha(isCurrent ? 0.5 : isVisited ? 0.32 : active ? 0.14 : 0.07);
    objs.lm.setAlpha(unlocked ? 1 : active ? 0.64 : 0.42);
    objs.island.setAlpha(unlocked ? 1 : active ? 0.82 : 0.62);

    // label pill
    const label = objs.label;
    const bg = label._bg;
    bg.clear();
    let fill;
    let stroke;
    let textColor;
    if (isCurrent) {
      fill = 0x0e5c4f;
      stroke = 0xffe2ad;
      textColor = "#fffdf8";
    } else if (isVisited) {
      fill = 0xfffdf8;
      stroke = 0xcdbfa6;
      textColor = "#0e5c4f";
    } else if (active) {
      fill = 0x0b1c20;
      stroke = 0x3f6b68;
      textColor = "#9fbbb5";
    } else {
      fill = 0x081418;
      stroke = 0x1d3438;
      textColor = "#5d7471";
    }
    bg.fillStyle(fill, isCurrent ? 0.97 : 0.9);
    bg.fillRoundedRect(-label._w / 2, -label._h / 2, label._w, label._h, label._h / 2);
    bg.lineStyle(1.5, stroke, isCurrent ? 0.95 : 0.7);
    bg.strokeRoundedRect(-label._w / 2, -label._h / 2, label._w, label._h, label._h / 2);
    label._txt.setColor(textColor);
    label._interactive = unlocked;
    // 手機打開 bottom-sheet 對話卡時，站點標籤收起，避免同 HUD 重疊
    const hideLabelForSheet = this.cardOpen && window.innerWidth < 700;
    label.setVisible((active || isVisited || isCurrent) && !hideLabelForSheet);
    meta.labelVisible = label.visible;
  }

  focusStation(key) {
    const meta = STATION_META[key];
    if (!meta) return;
    const cam = this.cameras.main;
    cam.stopFollow();
    try {
      cam.panEffect.reset();
    } catch (e) {
      /* ignore */
    }
    cam.pan(meta.x, meta.y - 34, this.reducedMotion ? 0 : 480, "Sine.easeInOut", false);
  }

  openCard(data) {
    this.setWorld(data || {});
    this.cardOpen = true;
    this.autoTargetKey = null;
    this.pointerTarget = null;
    this.movingToPointer = false;
    this.reachArmed = false;
    if (this.trail) this.trail.emitting = false;
    const meta = STATION_META[this.currentKey];
    if (meta) {
      const cam = this.cameras.main;
      cam.stopFollow();
      try {
        cam.panEffect.reset();
      } catch (e) {
        /* ignore */
      }
      const fp = this.focusPointFor(meta);
      cam.pan(fp.x, fp.y, this.reducedMotion ? 0 : 420, "Sine.easeInOut", false);
    }
    const self = this;
    Object.keys(this.stationObjs).forEach(function (k) {
      self.updateStationVisual(k);
    });
    this.redrawPath();
  }

  closeCard() {
    this.cardOpen = false;
    this.movingToPointer = false;
    this.pointerTarget = null;
    if (this.player) this.startFollowPlayer();
    if (this.currentKey && STATION_META[this.currentKey] && this.player) {
      const m = STATION_META[this.currentKey];
      const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, m.x, m.y + 18);
      this.reachArmed = d > 105;
    } else {
      this.reachArmed = true;
    }
  }

  placePlayer(data) {
    this.setWorld(data || {});
    const key = data.currentKey || this.currentKey;
    const meta = STATION_META[key];
    if (!meta || !this.player) return;
    this.player.setPosition(meta.x, meta.y + 28);
    this.autoTargetKey = null;
    this.pointerTarget = null;
    this.movingToPointer = false;
    if (data.cardOpen) {
      this.cardOpen = true;
      this.reachArmed = false;
      const cam = this.cameras.main;
      cam.stopFollow();
      try {
        cam.panEffect.reset();
      } catch (e) {
        /* ignore */
      }
      const fp = this.focusPointFor(meta);
      cam.centerOn(fp.x, fp.y);
    } else {
      this.cardOpen = false;
      this.reachArmed = false;
      this.startFollowPlayer();
      const fp = this.focusPointFor(meta);
      this.cameras.main.centerOn(fp.x, fp.y);
    }
    const self = this;
    Object.keys(this.stationObjs).forEach(function (k) {
      self.updateStationVisual(k);
    });
    this.redrawPath();
  }

  advanceTo(data) {
    this.setWorld({
      currentKey: data.currentKey,
      visitedKeys: data.visitedKeys,
      activeKeys: data.activeKeys,
    });
    this.cardOpen = false;
    this.pointerTarget = null;
    this.movingToPointer = false;
    this.reachArmed = true;
    this.startFollowPlayer();
    this.autoTargetKey = data.autoWalk ? data.currentKey : null;
    this.updateStationVisual(data.currentKey);
    this.redrawPath();
  }

  burst(key) {
    const meta = STATION_META[key];
    if (!meta) return;
    const objs = this.stationObjs[key];
    if (objs) {
      if (this.burstEmitter) {
        this.burstEmitter.setParticleTint(meta.color);
        this.burstEmitter.explode(this.reducedMotion ? 8 : 26, meta.x, meta.y - 56);
      }
      if (!this.reducedMotion) {
        const g = objs.glow;
        this.tweens.add({
          targets: g,
          alpha: 0.85,
          scale: g.scale * 1.12,
          duration: 220,
          yoyo: true,
          ease: "Sine.easeOut",
        });
        const cam = this.cameras.main;
        cam.shake(160, 0.002);
      }
    }
  }

  celebrateAll() {
    if (!this.rainEmitter) return;
    const cam = this.cameras.main;
    const view = cam.worldView;
    const self = this;
    const tints = [0xffe2a0, 0x9be3d2, 0xf3b6a8];
    const waves = this.reducedMotion ? 1 : 3;
    for (let w = 0; w < waves; w++) {
      this.time.delayedCall(w * 380, function () {
        try {
          if (!self.rainEmitter || !self.scene || !self.scene.isActive()) return;
          self.rainEmitter.setParticleTint(tints[w % tints.length]);
          const count = self.reducedMotion ? 8 : 16;
          for (let i = 0; i < count; i++) {
            const x = view.x + Math.random() * view.width;
            const y = view.y - 10 + Math.random() * 80;
            self.rainEmitter.emitParticleAt(x, y, 1);
          }
        } catch (e) {
          /* ignore */
        }
      });
    }
  }

  command(name, payload) {
    switch (name) {
      case "setMode":
        this.setMode(payload);
        break;
      case "setWorld":
        this.setWorld(payload || {});
        break;
      case "openCard":
        this.openCard(payload || {});
        break;
      case "closeCard":
        this.closeCard();
        break;
      case "placePlayer":
        this.placePlayer(payload || {});
        break;
      case "advanceTo":
        this.advanceTo(payload || {});
        break;
      case "focusStation":
        this.focusStation(payload);
        break;
      case "burst":
        this.burst(payload);
        break;
      case "celebrateAll":
        this.celebrateAll();
        break;
      default:
        break;
    }
  }

  /* ------------------------------------------------------------------ update */

  update(time, delta) {
    const dt = Math.min(delta || 16, 48) / 1000;
    // 霧慢慢飄
    if (!this.reducedMotion) {
      for (let i = 0; i < this.fogList.length; i++) {
        const f = this.fogList[i];
        f.x = f._baseX + Math.sin(time * 0.00007 + f._phase) * f._amp;
        f.y = f._baseY + Math.cos(time * 0.00005 + f._phase) * f._amp * 0.4;
      }
    }
    // 目的整理的軌道光點
    if (!this.reducedMotion) {
      for (let i = 0; i < this.orbiters.length; i++) {
        const o = this.orbiters[i];
        const a = time * o.speed + o.phase;
        o.img.x = o.cx + Math.cos(a) * o.rx;
        o.img.y = o.cy + Math.sin(a) * o.ry;
      }
    }

    if (this.mode === "landing") {
      if (!this.reducedMotion) {
        const t = time * 0.00006;
        this.cameras.main.centerOn(1200 + Math.sin(t) * 380, 760 + Math.cos(t * 0.8) * 140);
      } else {
        this.cameras.main.centerOn(1200, 760);
      }
      return;
    }
    if (this.mode !== "journey" || !this.player) return;

    const p = this.player;
    let vx = 0;
    let vy = 0;
    let moving = false;
    if (!this.cardOpen) {
      const k = this.keys;
      const left = k && (k.left.isDown || k.A.isDown);
      const right = k && (k.right.isDown || k.D.isDown);
      const up = k && (k.up.isDown || k.W.isDown);
      const down = k && (k.down.isDown || k.S.isDown);
      if (left) vx -= 1;
      if (right) vx += 1;
      if (up) vy -= 1;
      if (down) vy += 1;
      if (vx !== 0 || vy !== 0) {
        moving = true;
        this.autoTargetKey = null;
        this.pointerTarget = null;
        const len = Math.hypot(vx, vy) || 1;
        p.x += (vx / len) * this.speed * dt;
        p.y += (vy / len) * this.speed * dt;
      } else if (this.autoTargetKey) {
        const target = STATION_META[this.autoTargetKey];
        if (target) {
          const tx = target.x;
          const ty = target.y + 26;
          const dx = tx - p.x;
          const dy = ty - p.y;
          const d = Math.hypot(dx, dy);
          if (d > 7) {
            const step = Math.min(this.speed * dt, d);
            p.x += (dx / d) * step;
            p.y += (dy / d) * step;
            moving = true;
          } else {
            this.autoTargetKey = null;
          }
        } else {
          this.autoTargetKey = null;
        }
      } else if (this.pointerTarget) {
        const dx = this.pointerTarget.x - p.x;
        const dy = this.pointerTarget.y - p.y;
        const d = Math.hypot(dx, dy);
        if (d > 6) {
          const step = Math.min(this.speed * dt, d);
          p.x += (dx / d) * step;
          p.y += (dy / d) * step;
          moving = true;
        } else {
          this.pointerTarget = null;
        }
      }
    }
    p.x = Phaser.Math.Clamp(p.x, 56, WORLD.width - 56);
    p.y = Phaser.Math.Clamp(p.y, 80, WORLD.height - 56);

    // 角色動態
    if (moving) {
      this.playerBody.y = -Math.abs(Math.sin(time * 0.014)) * 5 - 2;
      this.playerBody.rotation = Math.sin(time * 0.014) * 0.06;
      this.playerShadow.setScale(0.92, 1);
    } else {
      this.playerBody.y = Math.sin(time * 0.003) * 2.4;
      this.playerBody.rotation = 0;
      this.playerShadow.setScale(1, 1);
    }
    if (this.trail) this.trail.emitting = moving && !this.cardOpen;

    // 行到當前站附近 → 自動打開對話卡
    if (this.currentKey && !this.cardOpen) {
      const st = STATION_META[this.currentKey];
      if (st) {
        const d = Phaser.Math.Distance.Between(p.x, p.y, st.x, st.y + 18);
        if (d < 88 && this.reachArmed) {
          this.reachArmed = false;
          if (bridge.handlers.onStationReach) bridge.handlers.onStationReach(this.currentKey);
        } else if (d > 150) {
          this.reachArmed = true;
        }
      }
    }
  }
}
