/** "How it works" panel for the audience: a live demo that adds circles one stage at a time. */
import { IMAGES, sortedCoefficients } from '../data/images.js';
import { topCircles } from '../fourier/dft.js';
import { EpicycleRenderer } from '../render/epicycles.js';

const STEPS = [1, 2, 3, 5, 8, 16, 40, 150];

export function showHowItWorks(container, onClose) {
  container.innerHTML = `
    <h2>How does it work?</h2>
    <div class="howto">
      <div>
        <canvas></canvas>
        <div class="demo-count"></div>
      </div>
      <div>
        <p>Any closed drawing can be rebuilt from <b>circles spinning on circles</b>.</p>
        <p>Each circle spins at a whole-number speed (1, 2, 3 … turns, forwards or backwards) and rides on the tip of the one before. The last tip draws the picture.</p>
        <div class="formula">z(t) = Σ c<sub>k</sub> · e<sup>2πikt</sup></div>
        <p>The <b>Fourier transform</b> works out every circle's size and starting angle from the drawing.</p>
        <p><b>Big circles</b> give the rough shape, <b>small circles</b> add the detail. That's why the picture gets clearer as we add circles!</p>
      </div>
    </div>
    <p class="row"><button class="primary" data-m="close">Back to the game</button></p>`;
  const canvas = container.querySelector('canvas');
  const label = container.querySelector('.demo-count');
  const r = new EpicycleRenderer(canvas, { loopSeconds: 4, scale: 0.42 });
  const demo = IMAGES.find((i) => i.id === 'pi') ?? IMAGES[0];
  let step = 0;
  const show = () => {
    const n = STEPS[step % STEPS.length];
    r.setCoefficients(topCircles(sortedCoefficients(demo.id), n));
    label.textContent = `${n} circle${n === 1 ? '' : 's'}`;
    step++;
  };
  requestAnimationFrame(() => {
    r.resize();
    show();
  });
  let raf = 0;
  let last = performance.now();
  const loop = (now) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    r.frame(dt);
    if (r.progress > 1.35) show();
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  container.querySelector('[data-m="close"]').addEventListener('click', onClose);
  return () => cancelAnimationFrame(raf);
}
