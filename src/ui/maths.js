/** The maths shown on screen, typeset with KaTeX (bundled, works offline). */
import katex from 'katex';
import 'katex/dist/katex.css';

const tex = (s, display = false) => katex.renderToString(s, { throwOnError: false, displayMode: display, output: 'html' });

const fmt = (x, d = 2) => (Math.abs(x) < 0.005 ? '0' : x.toFixed(d));
const angular = (n) => {
  if (n === 0) return '';
  const k = 2 * Math.abs(n);
  return `${n < 0 ? '-' : ''}${k === 1 ? '' : k}\\pi t`;
};

/** "0.62\,e^{i(2\pi t + 1.31)}" for one coefficient. */
export function termTex(c) {
  const phase = c.phase;
  const inner = `${angular(c.freq)}${phase >= 0 ? '+' : '-'}${fmt(Math.abs(phase))}`;
  return `${fmt(c.amp)}\\,e^{i(${inner})}`;
}

/** The general formulas with the live number of circles N. */
export function formulaHtml(circles, color = '#f2c14e') {
  return `
    <div class="eq">${tex(`z(t) \\approx \\sum_{k=1}^{\\textcolor{${color}}{${circles}}} c_{n_k}\\, e^{2\\pi i\\, n_k t}`, true)}</div>
    <div class="eq">${tex('c_n = \\int_0^1 z(t)\\, e^{-2\\pi i\\, n t}\\, dt', true)}</div>`;
}

/** The first few actual terms of this drawing, biggest circle first. */
export function termsHtml(stageCoeffs, shown = 2) {
  const terms = stageCoeffs.filter((c) => c.freq !== 0);
  const head = terms.slice(0, shown).map(termTex).join(' + ').replace(/\+ -/g, '- ');
  const more = terms.length > shown ? ' + \\cdots' : '';
  return `<div class="eq terms">${tex(`z(t) \\approx ${head}${more}`)}</div>`;
}

export function inlineTex(s) {
  return tex(s);
}
