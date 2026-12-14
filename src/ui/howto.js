/** "How it works" panel for the audience: a live demo that adds circles one stage at a time. */
import { IMAGES, sortedCoefficients } from '../data/images.js';
import { topCircles, approximationError } from '../fourier/dft.js';
import { EpicycleRenderer } from '../render/epicycles.js';
import { formulaHtml } from './maths.js';

const STEPS = [1, 2, 3, 5, 8, 16, 40, 150];

export function showHowItWorks(container, onClose) {
  container.innerHTML = `
    <h2>How does it work?</h2>
    <div class="howto">
      <div>
        <canvas></canvas>
        <div class="demo-n"></div>
      </div>
      <div>
        <p>Any closed drawing can be rebuilt from <b>circles spinning on circles</b>. Each circle turns a whole number of times per loop, forwards or backwards, and rides on the tip of the one before. The last tip draws the picture.</p>
        <div class="eq">${formulaHtml('N')}</div>
        <p>Treat each point of the drawing as a complex number z(t). The <b>Fourier transform</b> (second line) gives every circle's size |c<sub>n</sub>| and starting angle.</p>
        <p>Big circles give the rough shape; small ones add the detail. More circles, smaller error, clearer picture.</p>
      </div>
    </div>
    <p class="actions"><button class="solid" data-m="close">Back to the game</button></p>`;
  const canvas = container.querySelector('canvas');
  const label = container.querySelector('.demo-n');
  const r = new EpicycleRenderer(canvas, { loopSeconds: 4, scale: 0.4 });
  const demo = IMAGES.find((i) => i.id === 'pi') ?? IMAGES[0];
  const sorted = sortedCoefficients(demo.id);
  let step = 0;
  const show = () => {
    const n = STEPS[step % STEPS.length];
    r.setCoefficients(topCircles(sorted, n), { grow: true });
    label.innerHTML = `N = <b>${n}</b> · error ${(approximationError(sorted, n) * 100).toFixed(1)}%`;
    step++;
  };
  let raf = 0;
  let last = performance.now();
  const loop = (now) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    r.frame(dt);
    if (r.progress > 1.3) show();
    raf = requestAnimationFrame(loop);
  };
  requestAnimationFrame(() => {
    r.resize();
    show();
    raf = requestAnimationFrame(loop);
  });
  container.querySelector('[data-m="close"]').addEventListener('click', onClose);
  return () => cancelAnimationFrame(raf);
}
