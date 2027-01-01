import assert from 'node:assert/strict';
import { expect, it } from 'test-anywhere';
import { createTranslator, checkEquivalence } from '../src/index.js';
import append from '../../examples/rosetta/7796.json' with { type: 'json' };

const translator = createTranslator();
const nested = `function combine(a, b, c, d, e, f, g, h, i, j) {
  return a + b + c + d + e + f + g * 10 + h * 100 + i * 1000 + j * 10000;
}
console.log(3 + combine(1, 2, 3, 4, 5, 6, 7, 8, 9, combine(1, 2, 3, 4, 5, 6, 7, 8, 9, 0)));`;

for (const to of ['nasm', 'gas', 'arm64']) {
  it(`preserves stack arguments and surrounding operands in ${to}`, () => {
    for (const source of [append.source, nested]) {
      const result = checkEquivalence(translator, {
        source,
        from: 'javascript',
        to,
      });
      expect(result.differences).toEqual([]);
    }
  });

  it(`rejects a mismatched stack slot in ${to}`, () => {
    const code = translator.translate(nested, 'javascript', to);
    const [before, after] = {
      nasm: ['[rbp + 16]', '[rbp + 24]'],
      gas: ['16(%rbp), %rax', '24(%rbp), %rax'],
      arm64: ['[x29, #96]', '[x29, #104]'],
    }[to];
    assert.ok(code.includes(before));
    assert.throws(() =>
      translator.translate(code.replace(before, after), to, 'javascript')
    );
  });
}
