import { describe, expect, it } from 'test-anywhere';
import { createGrammarTranslator } from '../src/translator.js';
import { machineTargetIds } from '../src/formal/machine.js';
import { checkEquivalence } from '../src/translation/equivalence.js';

const translator = createGrammarTranslator();
const literals = `const flag = true;
console.log(flag === false);
console.log(flag !== true);
console.log(true === flag);
console.log(false !== flag);
console.log(flag && false);
console.log(flag || true);
console.log(!flag);
console.log(0 === 1);
console.log(1 !== 0);`;

const shortCircuit = `function probe() {
  console.log(44);
  return 1 < 2;
}
if (false && probe()) { console.log(0); }
if (true || probe()) { console.log(1); }
const flag = true;
if (flag === false) { console.log(2); }
if (flag !== false) { console.log(3); }`;

describe('Boolean operands in machine branches', () => {
  for (const to of machineTargetIds) {
    it(`keeps literal comparisons distinct from numeric and implicit truth tests in ${to}`, () => {
      for (const source of [literals, shortCircuit]) {
        const result = checkEquivalence(translator, {
          source,
          from: 'javascript',
          to,
        });
        expect(result.differences).toEqual([]);
        expect(result.equivalent).toBe(true);
      }
    });
  }

  it('keeps a reassigned Boolean slot even with the private spelling', () => {
    const source = 'let flag = true; flag = false; console.log(flag);';
    const written = translator.translate(source, 'javascript', 'jvm');
    const altered = written.replace(' is flag J', ' is utid_bool0 J');
    expect(altered).not.toBe(written);
    const read = translator.toMeta(altered, 'jvm');
    expect(read.main.statements.map(({ kind }) => kind)).toEqual([
      'Declaration',
      'Assignment',
      'Print',
    ]);
    expect(read.main.statements[2].value.kind).toBe('Name');
  });
});
