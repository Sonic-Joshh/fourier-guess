/**
 * Canvas renderer for epicycles: faint circles, radius lines, and a glowing traced outline.
 * Keeps its own animation clock; call frame(dtSeconds) from requestAnimationFrame.
 */
import { epicycleChain, reconstruct } from '../fourier/dft.js';

const MAX_DRAWN_CIRCLES = 300; // beyond this the circles are sub-pixel anyway
const PATH_SAMPLES = 1600;

export class EpicycleRenderer {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {{loopSeconds?:number, color?:string, glow?:string, scale?:number}} [opts]
   */
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.loopSeconds = opts.loopSeconds ?? 7;
    this.color = opts.color ?? '#7ef9ff';
    this.glow = opts.glow ?? '0, 220, 255';
    this.scale = opts.scale ?? 0.42; // fraction of the shorter side used for radius 1
    this.speed = 1;
    this.showCircles = true;
    this.paused = false;
    this.coeffs = [];
    this.path = [];
    this.progress = 0; // loops drawn since restart (0..∞)
    this.fill = 0; // 0..1 opacity of the filled silhouette (used on reveal)
    this.fillTarget = 0;
    this.width = 0;
    this.height = 0;
    this.dpr = 1;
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

  /** Swap in a new set of circles. restart=true starts the trace again from the beginning. */
  setCoefficients(coeffs, { restart = true, speedBoost = 1 } = {}) {
    this.coeffs = coeffs;
    this.path = reconstruct(coeffs, PATH_SAMPLES);
    this.speedBoost = speedBoost;
    if (restart) this.progress = 0;
  }

  /** Where the drawing sits: scale = fraction of the shorter side, centerY = fraction of the height. */
  setLayout({ scale, centerY }) {
    if (scale) this.scale = scale;
    if (centerY) this.centerY = centerY;
  }

  restart() {
    this.progress = 0;
  }

  setFill(on) {
    this.fillTarget = on ? 1 : 0;
    if (!on) this.fill = 0;
  }

  frame(dt) {
    if (!this.paused) this.progress += (dt * this.speed * (this.speedBoost ?? 1)) / this.loopSeconds;
    this.fill += (this.fillTarget - this.fill) * Math.min(1, dt * 1.5);
    this.draw();
  }

  draw() {
    const { ctx, width: w, height: h, dpr } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (!this.coeffs.length) return;
    const s = Math.min(w, h) * this.scale;
    const ox = w / 2;
    const oy = h * (this.centerY ?? 0.5);
    const X = (p) => ox + p.x * s;
    const Y = (p) => oy + p.y * s;
    const t = this.progress % 1;
    const done = this.progress >= 1;
    const n = this.path.length;
    const upto = done ? n : Math.floor(this.progress * n);

    // filled silhouette (reveal)
    if (this.fill > 0.01) {
      ctx.beginPath();
      this.path.forEach((p, i) => (i ? ctx.lineTo(X(p), Y(p)) : ctx.moveTo(X(p), Y(p))));
      ctx.closePath();
      ctx.fillStyle = `rgba(${this.glow}, ${0.16 * this.fill})`;
      ctx.fill('evenodd');
    }

    // traced outline with a cheap glow: wide faint strokes under a thin bright one
    if (upto > 1) {
      ctx.save();
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.globalCompositeOperation = 'lighter';
      ctx.beginPath();
      ctx.moveTo(X(this.path[0]), Y(this.path[0]));
      for (let i = 1; i < upto; i++) ctx.lineTo(X(this.path[i]), Y(this.path[i]));
      if (done) ctx.closePath();
      else ctx.lineTo(X(this.tip(t)), Y(this.tip(t)));
      for (const [lw, a] of [[14, 0.06], [7, 0.14], [3.5, 0.35]]) {
        ctx.lineWidth = lw;
        ctx.strokeStyle = `rgba(${this.glow}, ${a})`;
        ctx.stroke();
      }
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = this.color;
      ctx.stroke();
      ctx.restore();
    }

    if (!this.showCircles) return;
    const drawn = this.coeffs.slice(0, MAX_DRAWN_CIRCLES + 1);
    const chain = epicycleChain(drawn, t);
    ctx.save();
    ctx.lineWidth = 1;
    for (let i = 1; i < drawn.length; i++) {
      const r = drawn[i].amp * s;
      if (r < 0.6) continue;
      const c = chain[i];
      ctx.strokeStyle = `rgba(255,255,255,${i < 4 ? 0.22 : 0.12})`;
      ctx.beginPath();
      ctx.arc(X(c), Y(c), r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    for (let i = 1; i < chain.length; i++) {
      if (i === 1) ctx.moveTo(X(chain[1]), Y(chain[1]));
      else ctx.lineTo(X(chain[i]), Y(chain[i]));
    }
    ctx.stroke();
    const tip = chain[chain.length - 1];
    ctx.fillStyle = '#fff';
    ctx.shadowColor = this.color;
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(X(tip), Y(tip), 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  tip(t) {
    const chain = epicycleChain(this.coeffs, t);
    return chain[chain.length - 1];
  }
}
