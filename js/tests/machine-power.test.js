import { describe, expect, it } from 'test-anywhere';
import { createGrammarTranslator } from '../src/translator.js';
import { machineTargetIds } from '../src/formal/machine.js';
import { checkEquivalence } from '../src/translation/equivalence.js';
import { readJvm } from '../src/formal/machine-reader.js';
import { foldPowers } from '../src/formal/machine-power.js';

const translator = createGrammarTranslator();
const source = `function base() { console.log(17); return -2; }
console.log(base() ** 5);
console.log(1.25 ** 3);
console.log(3 ** 1);
console.log(2 ** 13);`;

describe('positive integer powers in machine code', () => {
  for (const to of machineTargetIds) {
    it(`recovers integer and real powers from ${to}`, () => {
      const result = checkEquivalence(translator, {
        source,
        from: 'javascript',
        to,
      });
      expect(result.differences).toEqual([]);
      expect(result.equivalent).toBe(true);
    });
  }

  it('evaluates each base once using exponentiation by squaring', () => {
    const { main } = readJvm(translator.translate(source, 'javascript', 'jvm'));
    expect(main.code.filter(([op]) => op === 'call')).toEqual([
      ['call', 'base', 0],
    ]);
    expect(main.code.filter(([, arg]) => arg === 'multiply').length).toBe(10);
  });

  it('leaves modified instructions and live temporaries visible', () => {
    const { main } = readJvm(
      translator.translate('console.log(3 ** 2);', 'javascript', 'jvm')
    );
    expect(foldPowers(main).code.some(([, arg]) => arg === 'power')).toBe(true);
    const index = main.code.findIndex(([, arg]) => arg === 'multiply');
    main.code[index] = ['arithmetic', 'add'];
    expect(foldPowers(main)).toBe(main);
    main.code[index] = ['arithmetic', 'multiply'];
    main.code.splice(-1, 0, ['load', 0], ['pop']);
    expect(foldPowers(main)).toBe(main);
  });

  it('rejects nonpositive, variable and fractional exponents', () => {
    for (const exponent of ['0', '-1', 'n', '2.5']) {
      expect(() =>
        translator.translate(
          `const n = 3; console.log(2 ** ${exponent});`,
          'javascript',
          'jvm'
        )
      ).toThrow();
    }
  });
});
