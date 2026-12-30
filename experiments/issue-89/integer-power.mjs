// Build the shared typed helper from executable code. The original operands
// are evaluated once, before this function, even when the exponent is zero.
import { createTranslator } from '../../js/src/index.js';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

function integerPower(first, second) {
  let product = 1;
  let factor = first;
  let exponent = second;
  while (exponent > 0) {
    if (exponent % 2 === 1) {
      product = product * factor;
    }
    exponent = Math.trunc(exponent / 2);
    if (exponent > 0) {
      factor = factor * factor;
    }
  }
  return product;
}

const translator = createTranslator();
const [helper] = translator.toMeta(
  integerPower.toString(),
  'javascript'
).functions;
helper.name = 'ut-integer-power';
const path = new URL('../../data/integer-arithmetic.json', import.meta.url);
const data = JSON.parse(readFileSync(path, 'utf8'));
assert.deepEqual(JSON.parse(JSON.stringify(helper)), data.helpers.power);
for (const base of [-3, 0, 1, 5]) {
  for (const exponent of [0, 1, 2, 3, 8, 13]) {
    assert.equal(integerPower(base, exponent), base ** exponent);
  }
}
