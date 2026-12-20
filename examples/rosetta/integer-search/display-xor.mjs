// Read the 64 color indices produced by page 8145 or 6957 in any profile.
import { readFileSync } from 'node:fs';
const indices = readFileSync(0, 'utf8').trim().split(/\s+/u);
if (
  indices.length !== 64 ||
  !indices.every((pixel) => /^[0-7]$/u.test(pixel))
) {
  throw new Error('Expected 64 RGB indices from 0 to 7');
}
const rgb = indices.map((pixel) =>
  [4, 2, 1].map((bit) => Number((Number(pixel) & bit) !== 0)).join(' ')
);
process.stdout.write(`P3\n8 8\n1\n${rgb.join('\n')}\n`);
