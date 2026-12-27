import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import { checkEquivalence, createTranslator } from '../src/index.js';
const translator = createTranslator();
const source =
  'print(2 ** 3 ** 2)\nprint((2 ** 3) ** 2)\nprint((-2) ** 2)\nprint(-2 ** 2)\n';
for (const [to, glyph] of Object.entries({
  lua: '^',
  vb: '^',
  r: '^',
  julia: '^',
  matlab: '^',
  d: '^^',
  crystal: '**',
  ruby: '**',
  ada: '**',
})) {
  it(`preserves nested powers and unary minus in ${to}`, () => {
    const result = checkEquivalence(translator, { source, from: 'python', to });
    assert.ok(result.equivalent, JSON.stringify(result.differences));
    assert.ok(result.translation.includes(` ${glyph} `));
    if (['matlab', 'vb', 'ada'].includes(to)) {
      assert.ok(result.translation.includes(`2 ${glyph} (3 ${glyph} 2)`));
    }
  });
}
it('uses the source grammar to associate ungrouped powers', () => {
  for (const [from, input] of [
    ['vb', 'Console.WriteLine(2 ^ 3 ^ 2)'],
    ['matlab', "fprintf('%d\\n', 2 ^ 3 ^ 2);"],
  ]) {
    assert.equal(
      translator.translateFragment(input, from, 'python'),
      'print((2 ** 3) ** 2)\n'
    );
  }
  for (const [from, input] of [
    ['lua', 'print(2 ^ 3 ^ 2)'],
    ['r', 'print(2 ** 3 ^ 2)'],
    ['d', 'writeln(2 ^^ 3 ^^ 2);'],
    ['julia', 'println(2 ^ 3 ^ 2)'],
  ]) {
    assert.equal(
      translator.translateFragment(input, from, 'python'),
      'print(2 ** 3 ** 2)\n'
    );
  }
});
it('rejects foreign power glyphs and ungrouped Ada chains', () => {
  for (const [from, input, glyph] of [
    ['d', 'writeln(2 ** 3);', '^^'],
    ['lua', 'print(2 ** 3)', '^'],
  ]) {
    assert.throws(
      () => translator.translateFragment(input, from, 'python'),
      (error) =>
        error.message.includes(`Expected "${glyph}" for exponentiation`)
    );
  }
  assert.throws(
    () =>
      translator.translateFragment(
        'Put (2 ** 3 ** 2, 0); New_Line;',
        'ada',
        'python'
      ),
    /Parenthesize chained powers/u
  );
  assert.throws(() => translator.toMeta('print(2 ^ 3)', 'python'));
});
