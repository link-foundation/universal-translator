import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import { checkEquivalence, createTranslator } from '../src/index.js';

const translator = createTranslator();
const source = `const n = -3;
const a = 7.5;
console.log(-7.5 % 3);
console.log(a % n);
console.log(n % 2.5);
console.log(-9 % 4);
let y = -5.75;
y = y % n;
console.log(y);`;

for (const to of [
  'php',
  'php@5',
  'c',
  'cpp',
  'objc',
  'go',
  'swift',
  'swift@1',
]) {
  it(`retains signed real remainders in mixed expressions and assignments in ${to}`, () => {
    const report = checkEquivalence(translator, {
      source,
      from: 'javascript',
      to,
    });
    assert.deepEqual(report.differences, []);
    assert.ok(report.equivalent);
    assert.equal(report.translation.match(/ut_real_remainder\(/gu)?.length, 5);
    assert.ok(!report.translation.includes('%='));
    assert.ok(report.translation.includes('-9 % 4'));
  });
}
