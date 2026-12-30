// Check the rendered byte digests without retaining programs across pages.
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import {
  controlledFile,
  expand,
} from '../../examples/rosetta/priority/controlled.mjs';

const recipes = readFileSync(controlledFile, 'utf8').trimEnd().split('\n');
const stride = Number(process.argv[2] ?? 1);
if (!Number.isSafeInteger(stride) || stride < 1) {
  throw new Error('Expected a positive integer stride');
}
let passed = 0;
const start = performance.now();
for (let index = 0; index < recipes.length; index += stride) {
  const { pageid, rows, sha256 } = JSON.parse(recipes[index]);
  if (expand(rows).sha256 !== sha256) {
    throw new Error(`Changed controlled source on page ${pageid}`);
  }
  passed++;
}
console.log(
  `Checked ${passed} recipes in ${Math.round(performance.now() - start)} ms`
);
