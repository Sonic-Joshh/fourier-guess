/**
 * Canvas renderer for epicycles: faint circles, radius lines, and a glowing traced outline.
 * Keeps its own animation clock; call frame(dtSeconds) from requestAnimationFrame.
 *
 * Motion:
 *  - new circles grow in from radius 0 before the pen starts drawing (GROW_SECONDS)
 *  - the previous stage's outline lingers as a fading ghost
 *  - on reveal, when the trace closes, the circles fade away and the shape "pops" (scale bump + fill)
 */
import { epicycleChain, reconstruct } from '../fourier/dft.js';

const MAX_DRAWN_CIRCLES = 300; // beyond this the circles are sub-pixel anyway
const PATH_SAMPLES = 1600;
const GROW_SECONDS = 0.55;
const POP_SECONDS = 0.45;

const easeOutBack = (x) => 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2;
const easeOutCubic = (x) => 1 - (1 - x) ** 3;

export class EpicycleRenderer {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {{loopSeconds?:number, color?:string, glow?:string, circleInk?:string, scale?:number, centerX?:number, centerY?:number}} [opts]
   */
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.loopSeconds = opts.loopSeconds ?? 7;
    this.color = opts.color ?? '#ff7b54';
    this.glow = opts.glow ?? '255, 123, 84';
    this.circleInk = opts.circleInk ?? '236, 230, 214';
    this.scale = opts.scale ?? 0.42; // fraction of the shorter side used for radius 1
    this.centerX = opts.centerX ?? 0.5;
    this.centerY = opts.centerY ?? 0.5;
    this.speed = 1;
    this.speedBoost = 1;
    this.paused = false;
    this.coeffs = [];
    this.oldCount = 0; // circles that existed before this stage (they don't grow in)
    this.path = [];
    this.ghost = null; // previous outline, fading out
    this.ghostAlpha = 0;
    this.progress = 0; // loops drawn since restart (0..∞)
    this.grow = 1; // 0..1 growth of newly added circles
    this.revealMode = false;
    this.pop = -1; // seconds since the revealed shape closed (-1 = not yet)
    this.onClosed = null; // called once when a reveal trace closes
    this.onPen = null; // called every frame with (pen speed / average speed, first pass?) or (null) when still
    this.lastTip = null;
    this.avgSpeed = 1;
    this.resize();
  }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.max(1, r.width);
    this.height = Math.max(1, r.height);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
  }

  /**
   * Swap in a new set of circles.
   * @param {object[]} coeffs sorted coefficients to draw
   * @param {{grow?: boolean, reveal?: boolean, instant?: boolean, speedBoost?: number}} [o]
   *   grow: new circles grow in first; reveal: pop when the trace closes; instant: show finished at once
   */
  setCoefficients(coeffs, { grow = true, reveal = false, instant = false, speedBoost = 1 } = {}) {
    if (this.path.length && !instant) {
      this.ghost = this.path;
      this.ghostAlpha = 0.5;
    } else this.ghost = null;
    this.oldCount = grow ? Math.min(this.coeffs.length, coeffs.length) : coeffs.length;
    this.coeffs = coeffs;
    this.path = reconstruct(coeffs, PATH_SAMPLES);
    this.avgSpeed = perimeter(this.path) || 1;
    this.speedBoost = speedBoost;
    this.revealMode = reveal;
    this.pop = instant && reveal ? POP_SECONDS : -1;
    this.grow = grow && !instant ? 0 : 1;
    this.progress = instant ? 1 : 0;
    this.lastTip = null;
  }

  /** Start the trace again (keeps circles). */
  restart() {
    this.progress = 0;
    this.lastTip = null;
    if (this.revealMode) this.pop = -1;
  }

  /** Where the drawing sits: scale = fraction of the shorter side, centerX/Y = fraction of width/height. */
  setLayout({ scale, centerX, centerY }) {
    if (scale) this.scale = scale;
    if (centerX) this.centerX = centerX;
    if (centerY) this.centerY = centerY;
  }

  /** The pen is moving (circles grown, not paused, not the finished reveal). */
  get drawing() {
    return this.grow >= 1 && !this.paused && this.pop < 0;
  }

  frame(dt) {
    if (!this.paused) {
      if (this.grow < 1) this.grow = Math.min(1, this.grow + dt / GROW_SECONDS);
      else {
        const before = this.progress;
        this.progress += (dt * this.speed * this.speedBoost) / this.loopSeconds;
        if (before < 1 && this.progress >= 1 && this.revealMode) {
          this.pop = 0;
          this.onClosed?.();
        }
      }
    }
    if (this.pop >= 0 && this.pop < POP_SECONDS) this.pop = Math.min(POP_SECONDS, this.pop + dt);
    if (this.ghost) {
      this.ghostAlpha -= dt * 0.45;
      if (this.ghostAlpha <= 0) this.ghost = null;
    }
    this.draw(dt);
  }

  draw(dt = 0) {
    const { ctx, width: w, height: h, dpr } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (!this.coeffs.length) return;

    // pop: a quick overshoot when the revealed shape closes
    const popT = this.pop >= 0 ? this.pop / POP_SECONDS : 0;
    const bump = this.pop >= 0 && popT < 1 ? 1 + 0.06 * Math.sin(Math.PI * easeOutCubic(popT)) : 1;
    const s = Math.min(w, h) * this.scale * bump;
    const ox = w * this.centerX;
    const oy = h * this.centerY;
    const X = (p) => ox + p.x * s;
    const Y = (p) => oy + p.y * s;
    const t = this.progress % 1;
    const done = this.progress >= 1;
    const n = this.path.length;
    const upto = done ? n : Math.floor(this.progress * n);

    if (this.ghost) {
      ctx.beginPath();
      this.ghost.forEach((p, i) => (i ? ctx.lineTo(X(p), Y(p)) : ctx.moveTo(X(p), Y(p))));
      ctx.closePath();
      ctx.strokeStyle = `rgba(${this.circleInk}, ${this.ghostAlpha * 0.35})`;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // filled silhouette once the reveal closes
    if (this.pop >= 0) {
      const a = Math.min(1, popT * 1.6);
      ctx.beginPath();
      this.path.forEach((p, i) => (i ? ctx.lineTo(X(p), Y(p)) : ctx.moveTo(X(p), Y(p))));
      ctx.closePath();
      ctx.fillStyle = `rgba(${this.glow}, ${0.5 * a})`;
      ctx.fill('evenodd');
    }

    // traced outline with a soft glow: wide faint strokes under a thin bright one
    if (upto > 1) {
      ctx.save();
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(X(this.path[0]), Y(this.path[0]));
      for (let i = 1; i < upto; i++) ctx.lineTo(X(this.path[i]), Y(this.path[i]));
      if (done) ctx.closePath();
      else {
        const tip = this.tipAt(t);
        ctx.lineTo(X(tip), Y(tip));
      }
      ctx.globalCompositeOperation = 'lighter';
      for (const [lw, a] of [[10, 0.05], [5, 0.12]]) {
        ctx.lineWidth = lw;
        ctx.strokeStyle = `rgba(${this.glow}, ${a})`;
        ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = this.color;
      ctx.stroke();
      ctx.restore();
    }

    // circles (fade out after the reveal closes); new circles grow in
    const circleAlpha = this.pop >= 0 ? Math.max(0, 1 - popT * 2) : 1;
    if (circleAlpha <= 0) {
      this.trackPen(null, dt);
      return;
    }
    const g = Math.max(0, easeOutBack(this.grow));
    const drawn = this.coeffs
      .slice(0, MAX_DRAWN_CIRCLES + 1)
      .map((c, i) => (i < this.oldCount || this.grow >= 1 ? c : { ...c, amp: c.amp * g }));
    const chain = epicycleChain(drawn, t);
    ctx.save();
    ctx.globalAlpha = circleAlpha;
    ctx.lineWidth = 1;
    for (let i = 1; i < drawn.length; i++) {
      const r = drawn[i].amp * s;
      if (r < 0.6) continue;
      const c = chain[i];
      ctx.strokeStyle = `rgba(${this.circleInk}, ${i < 4 ? 0.28 : 0.14})`;
      ctx.beginPath();
      ctx.arc(X(c), Y(c), r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = `rgba(${this.circleInk}, 0.6)`;
    ctx.beginPath();
    ctx.moveTo(X(chain[1]), Y(chain[1]));
    for (let i = 2; i < chain.length; i++) ctx.lineTo(X(chain[i]), Y(chain[i]));
    ctx.stroke();
    const tip = chain[chain.length - 1];
    ctx.fillStyle = '#fff6e8';
    ctx.shadowColor = this.color;
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(X(tip), Y(tip), 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    this.trackPen(this.drawing ? tip : null, dt);
  }

  /** Report pen speed relative to its average speed, so the drawing tone can follow it. */
  trackPen(tip, dt) {
    if (!this.onPen) return;
    if (!tip || dt <= 0) {
      this.lastTip = null;
      this.onPen(null);
      return;
    }
    if (this.lastTip) {
      const dist = Math.hypot(tip.x - this.lastTip.x, tip.y - this.lastTip.y);
      const expected = (this.avgSpeed * dt * this.speed * this.speedBoost) / this.loopSeconds;
      this.onPen(expected > 0 ? dist / expected : 1, this.progress < 1);
    }
    this.lastTip = tip;
  }

  tipAt(t) {
    const chain = epicycleChain(this.coeffs, t);
    return chain[chain.length - 1];
  }
}

function perimeter(pts) {
  let L = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    L += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return L;
}
