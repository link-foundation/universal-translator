import { describe, expect, it } from 'test-anywhere';
import { createGrammarTranslator } from '../src/translator.js';
import { machineTargetIds } from '../src/formal/machine.js';
import { checkEquivalence } from '../src/translation/equivalence.js';
import { readJvm } from '../src/formal/machine-reader.js';
import { wasmValueOperations } from '../src/formal/wasm-host.js';
import { foldPowers } from '../src/formal/machine-power.js';

const translator = createGrammarTranslator();
const source = `function base() { console.log(17); return -2; }
console.log(base() ** 5);
console.log(1.25 ** 3);
console.log(3 ** 1);
console.log(2 ** 13);`;

describe('powers in machine code', () => {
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
    it(`recovers real exponents and distinct base types from ${to}`, () => {
      const report = checkEquivalence(translator, {
        source: `const degree = 0.5;
console.log(9 ** degree);
console.log(2.25 ** degree);
console.log(4 ** 2.5);
console.log(0.25 ** 1.5);`,
        from: 'javascript',
        to,
      });
      expect(report.differences).toEqual([]);
      expect(report.equivalent).toBe(true);
    });
  }

  it('interprets WebAssembly real arguments as binary64 words', () => {
    const host = wasmValueOperations();
    const buffer = new DataView(new ArrayBuffer(8));
    const bits = (value) => {
      buffer.setFloat64(0, value);
      return buffer.getBigInt64(0);
    };
    expect(host.power_integer_real(9n, bits(0.5))).toBe(bits(3));
    expect(host.power_real(bits(0.25), bits(1.5))).toBe(bits(0.125));
  });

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

  const boundary = `function base() { console.log(17); return 2; }
const n = -2;
console.log(base() ** 0);
console.log(1.25 ** 0);
console.log(0 ** 0);
console.log(2 ** -1);
console.log(2 ** n);
console.log(0.5 ** n);`;
  for (const to of machineTargetIds) {
    it(`recovers zero, negative and variable integer powers from ${to}`, () => {
      const report = checkEquivalence(translator, {
        source: boundary,
        from: 'javascript',
        to,
      });
      expect(report.differences).toEqual([]);
      expect(report.equivalent).toBe(true);
    });
  }
  it('evaluates the base of a zero power once and promotes runtime exponents', () => {
    const { main } = readJvm(
      translator.translate(boundary, 'javascript', 'jvm')
    );
    expect(main.code.filter(([op]) => op === 'call')).toEqual([
      ['call', 'base', 0],
    ]);
    expect(main.code.filter(([op]) => op === 'to-real').length).toBe(3);
  });
});
