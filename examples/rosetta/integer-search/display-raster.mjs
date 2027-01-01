// Decode the checked numeric stream from any source profile as Netpbm.
import { readFileSync } from 'node:fs';

const page = process.argv[2];
if (!['12987', '6826'].includes(page)) {
  throw new Error('Choose 12987 (packed pixels) or 6826 (depth map)');
}
const packed = page === '12987';
const words = readFileSync(0, 'utf8').trim().split(/\s+/u);
const count = packed ? 2500 : 441;
const maximum = packed ? 2 ** 25 - 1 : 21;
if (
  words.length !== count ||
  words.some((s) => !/^\d+$/u.test(s) || Number(s) > maximum)
) {
  throw new Error(`Expected ${count} integers from zero through ${maximum}`);
}
console.log(packed ? 'P1\n250 250' : 'P2\n21 21\n21');
for (const word of words) {
  console.log(
    packed
      ? Number(word).toString(2).padStart(25, '0').split('').join(' ')
      : word
  );
}
