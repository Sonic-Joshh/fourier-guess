/**
 * Synthesised sound (Web Audio). No files to load, works offline.
 * Browsers only allow audio after a tap/click/key press, so unlock() runs on every gesture: the first
 * creates the audio context, later ones resume it if the browser suspended it (tab hidden, phone call,
 * screen locked, iOS "interrupted"). On iPhone, Web Audio is silenced by the ringer switch unless the
 * page asks for "playback" audio, so unlock() does that too.
 */
let ctx = null;
let master = null;
let muted = false;
let pen = null; // { osc, gain } for the drawing tone
let unlocked = false;

export function setMuted(m) {
  muted = m;
  if (master) master.gain.setTargetAtTime(m ? 0 : 1, ac().currentTime, 0.02);
}
export function isMuted() { return muted; }

function ac() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 1;
    master.connect(ctx.destination);
  }
  if (ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume?.().catch(() => {});
  return ctx;
}

/** Silent looping <audio>: on older iOS this moves the page into the "playback" audio category. */
let keepAlive = null;
function playbackCategory() {
  try {
    if (navigator.audioSession) {
      navigator.audioSession.type = 'playback'; // Safari 16.4+: ignore the ringer switch like a video would
      return;
    }
    if (!/iP(hone|ad|od)/.test(navigator.userAgent) && !(navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform))) return;
    if (!keepAlive) {
      keepAlive = document.createElement('audio');
      keepAlive.setAttribute('x-webkit-airplay', 'deny');
      keepAlive.preload = 'auto';
      keepAlive.loop = true;
      keepAlive.src = SILENT_WAV;
    }
    keepAlive.play()?.catch(() => {});
  } catch {
    /* best effort */
  }
}

/** 0.1 s of silence, 8 kHz 8-bit mono WAV. */
const SILENT_WAV = (() => {
  const n = 800;
  const bytes = new Uint8Array(44 + n);
  const v = new DataView(bytes.buffer);
  const str = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); v.setUint32(4, 36 + n, true); str(8, 'WAVE'); str(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
  str(36, 'data'); v.setUint32(40, n, true); bytes.fill(128, 44);
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return 'data:audio/wav;base64,' + btoa(bin);
})();

function tone(freq, start, dur, { type = 'sine', gain = 0.18 } = {}) {
  const a = ac();
  if (!a || muted) return;
  const t0 = a.currentTime + start;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(master);
  o.start(t0);
  o.stop(t0 + dur + 0.05);
}

/**
 * Drawing tone: a soft sine whose pitch follows the pen's speed (fast pen = higher note),
 * like the Fourier drawing reels. Call with null to fade it out.
 * @param {number|null} relSpeed pen speed divided by its average speed
 * @param {number} [level] 0..1 loudness (1 on the first pass, lower while retracing)
 */
export function penTone(relSpeed, level = 1) {
  const a = ctx; // never create the context here: only a user gesture may do that
  if (!a || a.state !== 'running') return;
  if (relSpeed == null || muted) {
    if (pen) {
      pen.gain.gain.setTargetAtTime(0, a.currentTime, 0.15);
      const p = pen;
      pen = null;
      setTimeout(() => p.osc.stop(), 900);
    }
    return;
  }
  if (!pen) {
    const osc = a.createOscillator();
    const gain = a.createGain();
    const lp = a.createBiquadFilter();
    osc.type = 'sine';
    lp.type = 'lowpass';
    lp.frequency.value = 1800;
    gain.gain.value = 0;
    osc.connect(lp).connect(gain).connect(master);
    osc.frequency.value = 300;
    osc.start();
    pen = { osc, gain, level: -1 };
  }
  if (pen.level !== level) {
    // smooth fade between loud (first pass) and soft (retrace)
    pen.gain.gain.setTargetAtTime(0.07 * level, a.currentTime, 0.35);
    pen.level = level;
  }
  const r = Math.min(4, Math.max(0.15, relSpeed));
  const freq = Math.min(880, Math.max(160, 320 * r ** 0.75));
  pen.osc.frequency.setTargetAtTime(freq, a.currentTime, 0.05);
}

export const sfx = {
  /** Call inside every click/tap/key press: creates or resumes the audio context and plays silence. */
  unlock() {
    if (ctx && ctx.state === 'running' && unlocked) return;
    playbackCategory();
    const a = ac();
    if (!a) return;
    unlocked = a.state === 'running';
    const b = a.createBuffer(1, 1, 22050);
    const src = a.createBufferSource();
    src.buffer = b;
    src.connect(a.destination);
    src.start(0);
  },
  stage() { tone(523, 0, 0.18, { type: 'triangle' }); tone(784, 0.09, 0.25, { type: 'triangle' }); },
  award() { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.08, 0.35, { type: 'triangle', gain: 0.2 })); },
  reveal() { [392, 523, 659, 880, 1175].forEach((f, i) => tone(f, i * 0.05, 0.6, { gain: 0.08 })); },
  pop() { tone(196, 0, 0.35, { type: 'triangle', gain: 0.25 }); tone(784, 0.02, 0.5, { gain: 0.12 }); },
  tick() { tone(1200, 0, 0.05, { type: 'square', gain: 0.04 }); },
  timeUp() { tone(330, 0, 0.25, { type: 'triangle', gain: 0.12 }); tone(247, 0.12, 0.35, { type: 'triangle', gain: 0.12 }); },
  click() { tone(900, 0, 0.04, { gain: 0.05 }); },
  win() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.12, 0.45, { type: 'triangle', gain: 0.18 })); },
  undo() { tone(500, 0, 0.12, { type: 'triangle' }); tone(350, 0.08, 0.18, { type: 'triangle' }); },
};
