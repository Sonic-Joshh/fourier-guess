#!/usr/bin/env node
/**
 * Convert the SVG outlines listed in data/images.json into sampled points for the game.
 *
 *   npm run images            convert everything
 *   npm run images -- --check fail (exit 1) on any warning, used in CI
 *
 * Supports <path>, <polygon>, <polyline>, <rect>, <circle>, <ellipse>, with their own transform="".
 * Several shapes or sub-paths are joined into one loop; a big jump between them prints a warning,
 * because the epicycles will draw that jump as a visible line.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import svgpath from 'svgpath';
import { svgPathProperties } from 'svg-path-properties';
import { joinSubpaths, normalise, resampleClosed } from '../src/fourier/resample.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MANIFEST = join(ROOT, 'data', 'images.json');
const OUT = join(ROOT, 'src', 'data', 'images.generated.json');
const SAMPLES = 1024;
const GAP_WARN = 0.12; // jump larger than 12% of the image size → warn

const attr = (tag, name) => {
  const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i'));
  return m ? (m[2] ?? m[3]) : null;
};
const num = (tag, name, d = 0) => Number.parseFloat(attr(tag, name) ?? d) || 0;

/** Turn every supported element of an SVG string into path data. */
export function svgToPathData(svg) {
  const body = svg.replace(/<!--[\s\S]*?-->/g, '').replace(/<(defs|clipPath|mask|symbol)[\s\S]*?<\/\1>/gi, '');
  const ds = [];
  for (const [tag, name] of body.matchAll(/<(path|polygon|polyline|rect|circle|ellipse)\b[^>]*>/gi)) {
    let d = null;
    const n = name.toLowerCase();
    if (n === 'path') d = attr(tag, 'd');
    else if (n === 'polygon' || n === 'polyline') {
      const nums = (attr(tag, 'points') ?? '').trim().split(/[\s,]+/).map(Number);
      if (nums.length >= 4) {
        d = 'M' + nums.slice(0, 2).join(' ') + ' L' + nums.slice(2).join(' ') + (n === 'polygon' ? ' Z' : '');
      }
    } else if (n === 'rect') {
      const x = num(tag, 'x'), y = num(tag, 'y'), w = num(tag, 'width'), h = num(tag, 'height');
      d = `M${x} ${y} H${x + w} V${y + h} H${x} Z`;
    } else if (n === 'circle' || n === 'ellipse') {
      const cx = num(tag, 'cx'), cy = num(tag, 'cy');
      const rx = n === 'circle' ? num(tag, 'r') : num(tag, 'rx');
      const ry = n === 'circle' ? rx : num(tag, 'ry');
      d = `M${cx - rx} ${cy} A${rx} ${ry} 0 1 0 ${cx + rx} ${cy} A${rx} ${ry} 0 1 0 ${cx - rx} ${cy} Z`;
    }
    if (!d) continue;
    const t = attr(tag, 'transform');
    ds.push(t ? svgpath(d).transform(t).toString() : d);
  }
  return ds;
}

/** Split path data into sub-paths (one per M) in absolute coordinates. */
export function splitSubpaths(d) {
  const abs = svgpath(d).abs().unarc().toString();
  return abs.split(/(?=M)/).map((s) => s.trim()).filter((s) => s.length > 1);
}

/** Sample a single sub-path densely by arc length. */
function sampleSubpath(d, perUnit) {
  const props = new svgPathProperties(d);
  const len = props.getTotalLength();
  if (!(len > 0)) return [];
  const n = Math.max(8, Math.ceil(len * perUnit));
  const pts = [];
  for (let i = 0; i < n; i++) {
    const p = props.getPointAtLength((i / n) * len);
    pts.push({ x: p.x, y: p.y });
  }
  return pts;
}

/**
 * Full conversion of one SVG string → normalised points + warnings.
 * @returns {{points:{x:number,y:number}[], warnings:string[], notes:string[], subpaths:number}}
 */
export function convertSvg(svg, samples = SAMPLES) {
  const subs = svgToPathData(svg).flatMap(splitSubpaths);
  if (subs.length === 0) throw new Error('no <path>/<polygon>/… shapes found');
  const lengths = subs.map((d) => new svgPathProperties(d).getTotalLength());
  const total = lengths.reduce((a, b) => a + b, 0);
  const perUnit = (samples * 8) / total;
  const parts = subs.map((d) => sampleSubpath(d, perUnit));
  const { points, maxGap } = joinSubpaths(parts);
  const notes = [];
  const warnings = [];
  if (subs.length > 1) {
    const msg = `${subs.length} separate strokes were joined into one loop`;
    if (maxGap > GAP_WARN) {
      warnings.push(`${msg}; the biggest jump is ${(maxGap * 100).toFixed(0)}% of the image size and will show as a straight line`);
    } else {
      notes.push(msg);
    }
  }
  return { points: resampleClosed(normalise(points), samples), warnings, notes, subpaths: subs.length };
}

function main() {
  const check = process.argv.includes('--check');
  const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
  const ids = new Set();
  const out = [];
  let problems = 0;
  for (const entry of manifest.images) {
    const where = `${entry.id ?? '(no id)'}`;
    try {
      for (const key of ['id', 'answer', 'category', 'file']) {
        if (!entry[key]) throw new Error(`missing "${key}"`);
      }
      if (ids.has(entry.id)) throw new Error('duplicate id');
      ids.add(entry.id);
      const file = join(ROOT, 'data', 'images', entry.file);
      if (!existsSync(file)) throw new Error(`file not found: data/images/${entry.file}`);
      const { points, warnings, notes } = convertSvg(readFileSync(file, 'utf8'));
      for (const n of notes) console.log(`  · ${where}: ${n}`);
      for (const w of warnings) { console.warn(`  ⚠ ${where}: ${w}`); problems++; }
      out.push({
        id: entry.id,
        answer: entry.answer,
        category: entry.category,
        difficulty: entry.difficulty ?? 2,
        ...(entry.stages ? { stages: entry.stages } : {}),
        ...(entry.credit ? { credit: entry.credit } : {}),
        points: points.map((p) => [Math.round(p.x * 1e4) / 1e4, Math.round(p.y * 1e4) / 1e4]),
      });
      console.log(`  ✓ ${where} (${entry.answer})`);
    } catch (err) {
      console.error(`  ✗ ${where}: ${err.message}`);
      problems++;
    }
  }
  writeFileSync(OUT, JSON.stringify(out) + '\n');
  console.log(`\nWrote ${out.length} images to src/data/images.generated.json`);
  if (problems) {
    console.warn(`${problems} problem(s) above.`);
    if (check) process.exit(1);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
