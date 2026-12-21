import { readFileSync } from 'node:fs';
const source = readFileSync(new URL('./tiles.ppm', import.meta.url), 'utf8');
const [kind, w, h, max, ...samples] = source.trim().split(/\s+/u);
if (
  kind !== 'P3' ||
  w !== '5' ||
  h !== '5' ||
  max !== '1' ||
  samples.length !== 75 ||
  samples.some((s) => !['0', '1'].includes(s))
) {
  throw new Error('Expected a 5 by 5 one-bit-per-channel P3 bitmap');
}
export const tiles = Array.from({ length: 25 }, (_, i) =>
  samples.slice(3 * i, 3 * i + 3).map(Number)
);
