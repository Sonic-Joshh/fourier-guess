#!/usr/bin/env node
/**
 * One-off generator for the bundled sample outlines in data/images/.
 * You do NOT need this to add your own images: just drop an SVG in data/images/.
 *
 *   node scripts/dev/make-samples.mjs <path to Natural Earth ne_50m_admin_0_countries.geojson>
 *
 * Sources: maths curves (self-made), hand-drawn landmark outlines (self-made),
 * glyphs from DejaVu Sans (free licence), country shapes from Natural Earth (public domain).
 */
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import opentype from 'opentype.js';

const OUT = resolve(dirname(fileURLToPath(import.meta.url)), '../../data/images');
const f = (n) => Math.round(n * 100) / 100;
const poly = (pts) => 'M' + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join(' L') + ' Z';
const svg = (d, vb) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}"><path d="${d}" fill="none" stroke="black"/></svg>\n`;
const write = (name, d, vb = '-1.2 -1.2 2.4 2.4') => writeFileSync(join(OUT, name), svg(d, vb));
const curve = (fn, n = 800, t0 = 0, t1 = 2 * Math.PI) =>
  Array.from({ length: n }, (_, i) => fn(t0 + ((t1 - t0) * i) / n));
/** Mirror a right half (top → bottom, y-down) into a full symmetric outline around x = 0. */
const mirror = (right) => [...right, ...[...right].reverse().map(([x, y]) => [-x, y])];

// ---- maths curves -------------------------------------------------------
write('heart.svg', poly(curve((t) => [16 * Math.sin(t) ** 3, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))])), '-18 -18 36 36');
write('star.svg', poly(Array.from({ length: 10 }, (_, i) => {
  const r = i % 2 ? 0.42 : 1;
  const a = -Math.PI / 2 + (i * Math.PI) / 5;
  return [r * Math.cos(a), r * Math.sin(a)];
})));
// Lemniscate of Bernoulli (∞)
write('infinity.svg', poly(curve((t) => {
  const d = 1 + Math.sin(t) ** 2;
  return [Math.cos(t) / d, (Math.sin(t) * Math.cos(t)) / d];
})));
// Fish curve
write('fish.svg', poly(curve((t) => [Math.cos(t) - Math.sin(t) ** 2 / Math.SQRT2, Math.cos(t) * Math.sin(t)])));
// Temple Fay's butterfly curve (one 12π sweep is a closed loop)
write('butterfly.svg', poly(curve((t) => {
  const r = Math.exp(Math.sin(t)) - 2 * Math.cos(4 * t) + Math.sin((2 * t - Math.PI) / 24) ** 5;
  return [r * Math.sin(t), -r * Math.cos(t)];
}, 3000, 0, 12 * Math.PI)), '-4 -4 8 8');

// ---- hand-drawn landmarks and objects (y-down) -------------------------------
// Eiffel Tower, right half from the antenna tip down to the centre of the arch
write('eiffel.svg', poly(mirror([
  [0.6, 0], [0.6, 18], [2.5, 22], [3, 34], [4.2, 40], [4.6, 44], [6, 80], [6.5, 98],
  [11, 98], [11, 104], [8.6, 104], [12, 130], [14, 148], [22, 150], [22, 160], [17, 160],
  [22, 190], [30, 222], [36, 238], [26, 238], [22, 228], [17, 220], [10, 214], [5, 212], [0.6, 211.5],
])), '-40 -5 80 250');

// Taj Mahal, built from y-up coordinates then flipped
const taj = mirror([
  [0, 152], [1, 150], [1.6, 141], [2.4, 135], [8, 131], [17, 125], [25, 116], [30, 105], [31, 93],
  [28, 81], [24, 74], [24, 63], [34, 63], [35, 70], [37, 75], [40, 79], [41, 85], [42, 79], [45, 75],
  [47, 70], [48, 63], [56, 63], [56, 10], [84, 10], [85, 108], [83, 110], [85.5, 116], [88, 122],
  [89.5, 130], [91, 122], [93.5, 116], [96, 110], [94, 108], [95, 10], [102, 10], [102, 0], [0.01, 0],
]).map(([x, y]) => [x, 160 - y]);
write('taj-mahal.svg', poly(taj), '-110 0 220 165');

// Light bulb (y-up circle, then flipped)
const bulb = [];
for (let a = -55; a <= 235; a += 5) {
  const r = (a * Math.PI) / 180;
  bulb.push([40 * Math.cos(r), 40 * Math.sin(r)]);
}
const neck = [[-15, -55], [-15, -62], [-17, -64], [-15, -66], [-17, -68], [-15, -70], [-17, -72], [-15, -74], [-8, -82]];
const bulbPts = [...bulb, ...neck, ...[...neck].reverse().map(([x, y]) => [-x, y])].map(([x, y]) => [x, -y]);
write('light-bulb.svg', poly(bulbPts), '-45 -45 90 130');

// Leaning Tower of Pisa: 8 stacked tiers with balconies, then tilted ~5°
const pisaRight = [[0, 0], [16, 0], [16, 6], [22, 8], [22, 16]];
let y = 16;
for (let tier = 0; tier < 6; tier++) {
  pisaRight.push([27, y + 1], [27, y + 4], [23, y + 4], [23, y + 20]);
  y += 20;
}
pisaRight.push([27, y + 1], [27, y + 4], [19, y + 4], [19, y + 22], [22, y + 23], [22, y + 26], [16, y + 26], [0.01, y + 26]);
const pisaUp = [...pisaRight, ...[...pisaRight].reverse().map(([x, yy]) => [-x, yy])];
const lean = (5 * Math.PI) / 180;
const pisa = pisaUp.map(([x, yy]) => [x * Math.cos(lean) + yy * Math.sin(lean), -(-x * Math.sin(lean) + yy * Math.cos(lean))]);
write('pisa.svg', poly(pisa), '-40 -175 110 180');

// Sydney Opera House: a platform with four sail shells
const opera = [[0, 0], [210, 0], [210, 12], [200, 14]];
const shell = (x0, x1, peakX, h) => {
  // convex front edge from (x1, base) up to the peak, then a straight steep back edge down at x0
  const pts = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    pts.push([x1 + (peakX - x1) * t, 14 + h * Math.sin((t * Math.PI) / 2) ** 1.4]);
  }
  pts.push([x0, 14 + h * 0.15]);
  return pts;
};
opera.push(...shell(160, 198, 150, 38), ...shell(118, 160, 105, 58), ...shell(72, 118, 60, 78), ...shell(25, 72, 18, 66));
opera.push([10, 14], [0, 12]);
write('opera-house.svg', poly(opera.map(([x, yy]) => [x, 100 - yy])), '-5 0 220 105');

// ---- glyphs -----------------------------------------------------------------
const FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';
if (existsSync(FONT)) {
  const font = opentype.parse(readFileSync(FONT).buffer);
  for (const [name, ch] of [['pi', 'π'], ['sigma', 'Σ'], ['sqrt', '√'], ['integral', '∫'], ['lambda', 'λ'], ['partial', '∂'], ['zeta', 'ζ'], ['aleph', 'ℵ']]) {
    const d = font.getPath(ch, 0, 0, 100).toPathData(2);
    const parts = d.split(/(?=M)/).length;
    // keep only the largest contour (drops holes and dots)
    const sub = d.split(/(?=M)/).sort((a, b) => b.length - a.length)[0];
    writeFileSync(join(OUT, `${name}.svg`), svg(sub, '-10 -110 120 140'));
    console.log(`${ch}: ${parts} contour(s)`);
  }
} else console.warn('DejaVu Sans not found; skipping glyphs');

// ---- countries --------------------------------------------------------------
const geo = process.argv[2];
if (geo && existsSync(geo)) {
  const data = JSON.parse(readFileSync(geo, 'utf8'));
  for (const [file, iso] of [['italy.svg', 'ITA'], ['australia.svg', 'AUS'], ['great-britain.svg', 'GBR'], ['sri-lanka.svg', 'LKA'], ['iceland.svg', 'ISL'], ['madagascar.svg', 'MDG'], ['usa.svg', 'USA']]) {
    const feat = data.features.find((x) => x.properties.ADM0_A3 === iso);
    const g = feat.geometry;
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
    // largest outer ring = mainland
    const ring = polys.map((p) => p[0]).sort((a, b) => b.length - a.length)[0];
    const lat0 = ring.reduce((s, p) => s + p[1], 0) / ring.length;
    const k = Math.cos((lat0 * Math.PI) / 180);
    const pts = ring.map(([lon, lat]) => [lon * k, -lat]);
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const vb = `${f(Math.min(...xs))} ${f(Math.min(...ys))} ${f(Math.max(...xs) - Math.min(...xs))} ${f(Math.max(...ys) - Math.min(...ys))}`;
    write(file, poly(pts), vb);
    console.log(`${iso}: ${ring.length} points`);
  }
} else console.warn('No Natural Earth file given; skipping countries');
console.log('done');
