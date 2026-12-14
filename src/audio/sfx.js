/** Tiny synthesised sound effects (Web Audio). No files, nothing to load. */
let ctx = null;
let muted = false;

export function setMuted(m) { muted = m; }
export function isMuted() { return muted; }

function ac() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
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
  o.connect(g).connect(a.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.05);
}

export const sfx = {
  /** call once on the first user gesture so browsers allow audio */
  unlock() { ac(); },
  stage() { tone(523, 0, 0.18, { type: 'triangle' }); tone(784, 0.09, 0.25, { type: 'triangle' }); },
  award() { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.08, 0.35, { type: 'triangle', gain: 0.2 })); },
  reveal() { [392, 523, 659, 880, 1175].forEach((f, i) => tone(f, i * 0.05, 0.6, { gain: 0.08 })); },
  tick() { tone(1200, 0, 0.05, { type: 'square', gain: 0.04 }); },
  timeUp() { tone(220, 0, 0.5, { type: 'sawtooth', gain: 0.1 }); },
  click() { tone(900, 0, 0.04, { gain: 0.05 }); },
  win() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.12, 0.45, { type: 'triangle', gain: 0.18 })); },
  undo() { tone(500, 0, 0.12, { type: 'triangle' }); tone(350, 0.08, 0.18, { type: 'triangle' }); },
};
