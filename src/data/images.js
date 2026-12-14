/** Image library: points come from images.generated.json (built by `npm run images`). */
import RAW from './images.generated.json';
import { dft, sortByAmplitude } from '../fourier/dft.js';

export const IMAGES = RAW;
const byId = new Map(RAW.map((img) => [img.id, img]));
const cache = new Map();

export function getImage(id) {
  return byId.get(id) ?? null;
}

/** Fourier coefficients of an image, biggest circle first (computed once, then cached). */
export function sortedCoefficients(id) {
  if (!cache.has(id)) {
    const img = byId.get(id);
    if (!img) return [];
    cache.set(id, sortByAmplitude(dft(img.points.map(([x, y]) => ({ x, y })))));
  }
  return cache.get(id);
}
