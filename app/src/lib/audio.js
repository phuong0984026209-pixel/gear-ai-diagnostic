// WebAudio 合成短音效（零外部音檔）
// 一定等到第一次用戶互動才建立 AudioContext；headless／無音效環境完全唔會 throw。
let ctx = null;
let muted = false;

function getCtx() {
  if (ctx) return ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    return ctx;
  } catch (e) {
    ctx = null;
    return null;
  }
}

export function unlockAudio() {
  try {
    const c = getCtx();
    if (c && c.state === "suspended") c.resume().catch(function () {});
  } catch (e) {
    /* ignore */
  }
}

export function setAudioMuted(m) {
  muted = !!m;
}

export function isAudioMuted() {
  return muted;
}

function tone(c, freq, start, dur, type, vol, freqEnd) {
  try {
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, start);
    if (freqEnd) osc.frequency.exponentialRampToValueAtTime(freqEnd, start + dur);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(vol, start + Math.min(0.02, dur * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  } catch (e) {
    /* ignore */
  }
}

const SFX = {
  click: function (c, t) {
    tone(c, 520, t, 0.06, "sine", 0.035, 460);
  },
  select: function (c, t) {
    tone(c, 660, t, 0.07, "triangle", 0.04, 720);
  },
  next: function (c, t) {
    tone(c, 600, t, 0.07, "sine", 0.035, 700);
  },
  error: function (c, t) {
    tone(c, 190, t, 0.13, "sine", 0.04, 150);
  },
  station: function (c, t) {
    tone(c, 523.25, t, 0.26, "triangle", 0.045);
    tone(c, 659.25, t + 0.09, 0.32, "triangle", 0.04);
  },
  gem: function (c, t) {
    tone(c, 659.25, t, 0.18, "triangle", 0.045);
    tone(c, 830.61, t + 0.07, 0.2, "triangle", 0.04);
    tone(c, 987.77, t + 0.14, 0.28, "sine", 0.04);
  },
  complete: function (c, t) {
    tone(c, 392, t, 0.5, "sine", 0.045);
    tone(c, 523.25, t + 0.08, 0.5, "sine", 0.04);
    tone(c, 659.25, t + 0.16, 0.6, "triangle", 0.04);
    tone(c, 783.99, t + 0.24, 0.7, "sine", 0.035);
  },
  toggle: function (c, t) {
    tone(c, 460, t, 0.05, "sine", 0.03, 520);
  },
};

export function playSfx(name) {
  if (muted) return;
  try {
    const c = getCtx();
    if (!c || c.state !== "running") return;
    const fn = SFX[name];
    if (fn) fn(c, c.currentTime + 0.005);
  } catch (e) {
    /* ignore */
  }
}
