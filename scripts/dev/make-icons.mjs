#!/usr/bin/env node
/**
 * One-off generator for extra sample outlines (v1.1): Font Awesome Free icons,
 * more DejaVu glyphs, and more Natural Earth countries / states.
 *
 *   node scripts/dev/make-icons.mjs <ne_10m_admin_0_countries_ind.geojson> <ne_50m_admin_0_countries.geojson> <ne_50m_admin_1_states_provinces.geojson> [outDir]
 *
 * Writes one SVG per entry of EXTRA below into data/images/ and adds any missing entry to
 * data/images.json. India comes from Natural Earth's India-worldview file so the map matches
 * India's official boundaries.
 *
 * Each outline keeps only its largest contour (by area), so holes and small
 * detached parts are dropped. Licences: Font Awesome Free icons are CC BY 4.0,
 * DejaVu fonts are free, Natural Earth is public domain.
 */
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import svgpath from 'svgpath';
import { svgPathProperties } from 'svg-path-properties';
import opentype from 'opentype.js';

const require = createRequire(import.meta.url);
const fa = require('@fortawesome/free-solid-svg-icons');
const ROOT = new URL('../../', import.meta.url).pathname;
const [indGeo, worldGeo, statesGeo, outArg] = process.argv.slice(2);
const OUT = outArg || join(ROOT, 'data/images');
mkdirSync(OUT, { recursive: true });
const f = (n) => Math.round(n * 100) / 100;
const svg = (d, vb) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}"><path d="${d}" fill="none" stroke="black"/></svg>\n`;

/** Signed-area magnitude of a closed sub-path, sampled along its length. */
function area(d) {
  const p = new svgPathProperties(d);
  const L = p.getTotalLength();
  if (!L) return 0;
  let a = 0;
  let prev = p.getPointAtLength(0);
  for (let i = 1; i <= 200; i++) {
    const q = p.getPointAtLength((L * i) / 200);
    a += prev.x * q.y - q.x * prev.y;
    prev = q;
  }
  return Math.abs(a / 2);
}
/** Largest closed contour of a path, as an absolute path string. */
function largest(d) {
  const abs = svgpath(d).abs().unshort().toString();
  const subs = abs.split(/(?=M)/).filter((s) => s.trim());
  return subs.map((s) => [s, area(s)]).sort((x, y) => y[1] - x[1])[0][0];
}
function bbox(d) {
  const p = new svgPathProperties(d);
  const L = p.getTotalLength();
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i <= 400; i++) {
    const q = p.getPointAtLength((L * i) / 400);
    x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y);
  }
  const m = 0.05 * Math.max(x1 - x0, y1 - y0);
  return `${f(x0 - m)} ${f(y0 - m)} ${f(x1 - x0 + 2 * m)} ${f(y1 - y0 + 2 * m)}`;
}
const save = (name, d) => writeFileSync(join(OUT, `${name}.svg`), svg(d, bbox(d)));


const FA = 'Icon from Font Awesome Free (CC BY 4.0)';
const DJ = 'Glyph from DejaVu Sans';
const NE = 'Natural Earth (public domain)';
// [id, source, answer, category, difficulty]; source = fa:<icon> | g:<char> | c:<ISO> | ind:<ISO> | s:<state name>
const EXTRA = [
  // difficulty 1
  ['bell', 'fa:bell', 'Bell', 'Object', 1], ['lightning', 'fa:bolt', 'Lightning bolt', 'Weather symbol', 1],
  ['bone', 'fa:bone', 'Bone', 'Object', 1], ['cloud', 'fa:cloud', 'Cloud', 'Weather symbol', 1],
  ['clover', 'fa:clover', 'Four-leaf clover', 'Plant', 1], ['crown', 'fa:crown', 'Crown', 'Object', 1],
  ['droplet', 'fa:droplet', 'Water drop', 'Thing in nature', 1], ['ghost', 'fa:ghost', 'Ghost', 'Spooky thing', 1],
  ['guitar', 'fa:guitar', 'Guitar', 'Musical instrument', 1], ['hand', 'fa:hand', 'Hand', 'Body part', 1],
  ['key', 'fa:key', 'Key', 'Object', 1], ['leaf', 'fa:leaf', 'Leaf', 'Plant', 1],
  ['magnet', 'fa:magnet', 'Magnet', 'Object', 1], ['moon', 'fa:moon', 'Moon', 'Space object', 1],
  ['plane', 'fa:plane', 'Aeroplane', 'Vehicle', 1], ['puzzle-piece', 'fa:puzzle-piece', 'Jigsaw puzzle piece', 'Object', 1],
  ['question-mark', 'g:?', 'Question mark', 'Symbol', 1], ['sailboat', 'fa:sailboat', 'Sailboat', 'Vehicle', 1],
  ['shirt', 'fa:shirt', 'T-shirt', 'Piece of clothing', 1], ['sock', 'fa:socks', 'Sock', 'Piece of clothing', 1],
  ['thumbs-up', 'fa:thumbs-up', 'Thumbs up', 'Hand gesture', 1], ['tooth', 'fa:tooth', 'Tooth', 'Body part', 1],
  ['tree', 'fa:tree', 'Christmas tree', 'Plant', 1], ['trophy', 'fa:trophy', 'Trophy', 'Object', 1],
  ['wrench', 'fa:wrench', 'Spanner', 'Tool', 1], ['dollar', 'fa:dollar-sign', 'Dollar sign ($)', 'Symbol', 1],
  ['two', 'g:2', 'Two (2)', 'Number', 1], ['three', 'g:3', 'Three (3)', 'Number', 1],
  ['five', 'g:5', 'Five (5)', 'Number', 1], ['seven', 'g:7', 'Seven (7)', 'Number', 1],
  ['india', 'ind:IND', 'India', 'Country', 1],
  // difficulty 2
  ['anchor', 'fa:anchor', 'Anchor', 'Object', 2], ['ampersand', 'g:&', 'Ampersand (&)', 'Symbol', 2],
  ['car', 'fa:car-side', 'Car', 'Vehicle', 2], ['chess-knight', 'fa:chess-knight', 'Knight', 'Chess piece', 2],
  ['chess-pawn', 'fa:chess-pawn', 'Pawn', 'Chess piece', 2], ['chess-rook', 'fa:chess-rook', 'Rook (castle)', 'Chess piece', 2],
  ['cow', 'fa:cow', 'Cow', 'Animal', 2], ['crow', 'fa:crow', 'Crow', 'Bird', 2],
  ['dog', 'fa:dog', 'Dog', 'Animal', 2], ['dove', 'fa:dove', 'Dove', 'Bird', 2],
  ['dumbbell', 'fa:dumbbell', 'Dumbbell', 'Object', 2], ['epsilon', 'g:ε', 'Epsilon (ε)', 'Greek letter', 2],
  ['euro', 'fa:euro-sign', 'Euro sign (€)', 'Symbol', 2], ['feather', 'fa:feather', 'Feather', 'Thing in nature', 2],
  ['gamma', 'g:γ', 'Gamma (γ)', 'Greek letter', 2], ['wizard-hat', 'fa:hat-wizard', 'Wizard hat', 'Piece of clothing', 2],
  ['helicopter', 'fa:helicopter', 'Helicopter', 'Vehicle', 2], ['horse', 'fa:horse', 'Horse', 'Animal', 2],
  ['fighter-jet', 'fa:jet-fighter', 'Fighter jet', 'Vehicle', 2], ['maharashtra', 's:Maharashtra', 'Maharashtra', 'Indian state', 2],
  ['mitten', 'fa:mitten', 'Mitten', 'Piece of clothing', 2], ['motorcycle', 'fa:motorcycle', 'Motorcycle', 'Vehicle', 2],
  ['mu', 'g:μ', 'Mu (μ)', 'Greek letter', 2], ['omega', 'g:Ω', 'Omega (Ω)', 'Greek letter', 2],
  ['phi', 'g:φ', 'Phi (φ)', 'Greek letter', 2], ['pizza', 'fa:pizza-slice', 'Pizza slice', 'Food item', 2],
  ['poop', 'fa:poo', 'Poop emoji', 'Emoji', 2], ['psi', 'g:ψ', 'Psi (ψ)', 'Greek letter', 2],
  ['rocket', 'fa:rocket', 'Rocket', 'Vehicle', 2], ['runner', 'fa:person-running', 'Running person', 'Person', 2],
  ['rupee', 'g:₹', 'Rupee sign (₹)', 'Symbol', 2], ['scissors', 'fa:scissors', 'Scissors', 'Tool', 2],
  ['skull', 'fa:skull', 'Skull', 'Spooky thing', 2], ['snowflake', 'fa:snowflake', 'Snowflake', 'Weather symbol', 2],
  ['spider', 'fa:spider', 'Spider', 'Animal', 2], ['tractor', 'fa:tractor', 'Tractor', 'Vehicle', 2],
  ['truck', 'fa:truck', 'Truck', 'Vehicle', 2], ['umbrella', 'fa:umbrella', 'Umbrella', 'Object', 2],
  ['bread', 'fa:bread-slice', 'Slice of bread', 'Food item', 2],
  // difficulty 3
  ['california', 's:California', 'California', 'American state', 3], ['chess-king', 'fa:chess-king', 'King', 'Chess piece', 3],
  ['church', 'fa:church', 'Church', 'Building', 3], ['cuba', 'c:CUB', 'Cuba', 'Country', 3],
  ['egypt', 'c:EGY', 'Egypt', 'Country', 3], ['exists', 'g:∃', 'There exists (∃)', 'Maths symbol', 3],
  ['forall', 'g:∀', 'For all (∀)', 'Maths symbol', 3], ['florida', 's:Florida', 'Florida', 'American state', 3],
  ['france', 'c:FRA', 'France', 'Country', 3], ['frog', 'fa:frog', 'Frog', 'Animal', 3],
  ['greenland', 'c:GRL', 'Greenland', 'Island', 3], ['hippo', 'fa:hippo', 'Hippo', 'Animal', 3],
  ['ireland', 'c:IRL', 'Ireland', 'Country', 3], ['japan', 'c:JPN', 'Japan (Honshu)', 'Country', 3],
  ['kerala', 's:Kerala', 'Kerala', 'Indian state', 3], ['kiwi', 'fa:kiwi-bird', 'Kiwi', 'Bird', 3],
  ['mexico', 'c:MEX', 'Mexico', 'Country', 3], ['mosquito', 'fa:mosquito', 'Mosquito', 'Insect', 3],
  ['nepal', 'c:NPL', 'Nepal', 'Country', 3], ['norway', 'c:NOR', 'Norway', 'Country', 3],
  ['pen-nib', 'fa:pen-nib', 'Fountain pen nib', 'Object', 3], ['spain', 'c:ESP', 'Spain', 'Country', 3],
  ['texas', 's:Texas', 'Texas', 'American state', 3], ['torii', 'fa:torii-gate', 'Torii gate', 'Landmark', 3],
  ['vietnam', 'c:VNM', 'Vietnam', 'Country', 3], ['xi', 'g:ξ', 'Xi (ξ)', 'Greek letter', 3],
  ['argentina', 'c:ARG', 'Argentina', 'Country', 3], ['chile', 'c:CHL', 'Chile', 'Country', 3],
  ['gujarat', 's:Gujarat', 'Gujarat', 'Indian state', 3], ['brazil', 'c:BRA', 'Brazil', 'Country', 3],
  // difficulty 4
  ['bangladesh', 'c:BGD', 'Bangladesh', 'Country', 4], ['germany', 'c:DEU', 'Germany', 'Country', 4],
  ['greece', 'c:GRC', 'Greece', 'Country', 4], ['peru', 'c:PER', 'Peru', 'Country', 4],
  ['portugal', 'c:PRT', 'Portugal', 'Country', 4], ['rajasthan', 's:Rajasthan', 'Rajasthan', 'Indian state', 4],
  ['russia', 'c:RUS', 'Russia', 'Country', 4], ['south-africa', 'c:ZAF', 'South Africa', 'Country', 4],
  ['tamil-nadu', 's:Tamil Nadu', 'Tamil Nadu', 'Indian state', 4], ['thailand', 'c:THA', 'Thailand', 'Country', 4],
  ['ukraine', 'c:UKR', 'Ukraine', 'Country', 4], ['finland', 'c:FIN', 'Finland', 'Country', 4],
  ['switzerland', 'c:CHE', 'Switzerland', 'Country', 4], ['new-zealand', 'c:NZL', 'New Zealand (South Island)', 'Country', 4],
  ['canada', 'c:CAN', 'Canada', 'Country', 4], ['saudi-arabia', 'c:SAU', 'Saudi Arabia', 'Country', 4],
];

const byName = new Map(Object.values(fa).filter((v) => v && v.iconName).map((v) => [v.iconName, v]));
const font = opentype.parse(readFileSync('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf').buffer);
const load = (p) => JSON.parse(readFileSync(p, 'utf8'));
const geo = { ind: load(indGeo), c: load(worldGeo), s: load(statesGeo) };

function ringPath(geom) {
  const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
  const ringArea = (r) => Math.abs(r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0));
  const ring = polys.map((p) => p[0]).sort((a, b) => ringArea(b) - ringArea(a))[0];
  const lat0 = ring.reduce((s, p) => s + p[1], 0) / ring.length;
  const k = Math.cos((lat0 * Math.PI) / 180);
  return 'M' + ring.map(([lon, lat]) => `${f(lon * k * 10)} ${f(-lat * 10)}`).join(' L') + ' Z';
}
function pathFor(src) {
  const [kind, ...rest] = src.split(':');
  const key = rest.join(':');
  if (kind === 'fa') {
    const ic = byName.get(key);
    if (!ic) throw new Error(`no Font Awesome icon ${key}`);
    return [largest(Array.isArray(ic.icon[4]) ? ic.icon[4].join(' ') : ic.icon[4]), FA];
  }
  if (kind === 'g') return [largest(font.getPath(key, 0, 0, 100).toPathData(2)), DJ];
  const feats = geo[kind].features;
  const feat = kind === 's'
    ? feats.find((x) => x.properties.name === key)
    : feats.find((x) => x.properties.ADM0_A3 === key);
  if (!feat) throw new Error(`no geography ${src}`);
  return [ringPath(feat.geometry), NE];
}

const manifestPath = join(ROOT, 'data/images.json');
const manifest = load(manifestPath);
const have = new Set(manifest.images.map((i) => i.id));
for (const [id, src, answer, category, difficulty] of EXTRA) {
  const [d, credit] = pathFor(src);
  save(id, d);
  if (!have.has(id) && !outArg) manifest.images.push({ id, answer, category, difficulty, file: `${id}.svg`, credit });
}
if (!outArg) writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
console.log(`${EXTRA.length} outlines written to ${OUT}`);
