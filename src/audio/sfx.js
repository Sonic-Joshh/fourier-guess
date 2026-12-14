/**
 * Synthesised sound (Web Audio). No files to load, works offline.
 * Safari only allows audio after a tap/click/key press, so unlock() must run inside the first gesture.
 */
let ctx = null;
let master = null;
let muted = false;
let pen = null; // { osc, gain } for the drawing tone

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
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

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
  /** Call inside the first click/tap/key press: creates the audio context and plays silence (Safari). */
  unlock() {
    const a = ac();
    if (!a) return;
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
