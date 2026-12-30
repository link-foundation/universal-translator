import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import { checkEquivalence, createTranslator } from '../src/index.js';

const translator = createTranslator();
const source = `for (let row = 0; row < 3; row++) {
  let out = "";
  for (let i = 0; i < row * 4000; i++) {
    if (i % 2 === 0) out += "ω";
    else out += ".";
  }
  console.log(out);
}`;

it('groups long append-only SQLite lines without copying every prefix', () => {
  const { translation, equivalent } = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'sql',
  });
  assert.ok(equivalent);
  assert.match(translation, /group_concat\(ut_row, '' ORDER BY ut_tick\)/u);
  for (const [before, after] of [
    ['ut_line + 1', 'ut_line'],
    ['ORDER BY ut_tick', 'ORDER BY ut_pc'],
    ['GROUP BY ut_line', 'GROUP BY ut_tick'],
    ["ut_row, ''", "ut_row, ':'"],
    ["v_out, 'ω'", 'v_out, v_out'],
  ]) {
    const changed = translation.replace(before, after);
    assert.notEqual(changed, translation);
    assert.throws(() => translator.toMeta(changed, 'sql'));
  }
});

it('rejects oversized SQLite prefixes when the program reuses them', () => {
  for (const extra of ['console.log(out);', 'out = "";', 'out += out;']) {
    const changed = source.replace(
      '  console.log(out);',
      `  ${extra}\n  console.log(out);`
    );
    assert.throws(() => translator.translate(changed, 'javascript', 'sql'));
  }
});
