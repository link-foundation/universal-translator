import { it } from 'test-anywhere';
import assert from 'node:assert/strict';
import { createTranslator, checkEquivalence } from '../src/index.js';
const translator = createTranslator();
for (const to of ['ruby', 'crystal', 'bash', 'agda', 'sql']) {
  it(`preserves Boolean bindings and negation in ${to}`, () => {
    for (const input of [true, false]) {
      const source = `const enabled = ${input};\nconsole.log(!enabled);\n`;
      const result = checkEquivalence(translator, {
        source,
        from: 'javascript',
        to,
      });
      assert.ok(result.equivalent, JSON.stringify(result.differences));
      const [binding, print] = translator.toMeta(result.translation, to).main
        .statements;
      assert.equal(binding.value.kind, 'Boolean');
      assert.equal(binding.value.value, input);
      assert.equal(print.value.operator, 'not');
      assert.equal(print.value.operand.type, 'boolean');
      assert.equal(print.value.type, 'boolean');
    }
  });
}
it('keeps ordinary Bash numeric bindings integral', () => {
  for (const digit of [0, 1]) {
    const program = translator.toMeta(
      `enabled=${digit}\necho "$enabled"\n`,
      'bash'
    );
    assert.equal(program.main.statements[0].value.kind, 'Number');
  }
});
