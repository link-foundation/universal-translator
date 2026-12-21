// Display base-100000000 pairs emitted by page 13560 in decimal.
import { readFileSync } from 'node:fs';

const words = readFileSync(0, 'utf8').trim().split(/\r?\n/u);
if (words.length % 2 || words.some((word) => !/^\d{1,8}$/u.test(word))) {
  throw new Error('Expected pairs of nonnegative eight-digit words');
}
for (let i = 0; i < words.length; i += 2) {
  console.log(String(BigInt(words[i]) * 100000000n + BigInt(words[i + 1])));
}
