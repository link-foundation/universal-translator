import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import { checkEquivalence, createTranslator } from '../src/index.js';

const translator = createTranslator();
function roundTrip(source) {
  const checked = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'sql',
  });
  assert.ok(checked.equivalent);
  assert.ok(
    checkEquivalence(translator, {
      source: checked.translation,
      from: 'sql',
      to: 'javascript',
    }).equivalent
  );
}
const cursor =
  'let cursor = 0; while (cursor < 3) { const scratch = [0]; scratch[0] = cursor + 1; cursor = scratch[0]; } console.log(cursor);';
const lookup =
  'let labels = [""]; for (let i = 0; i < 2; i++) { labels = ["a","b"]; console.log(labels[i]); labels = [""]; }';
it('distinguishes fresh scratch storage from feedback through a persistent vector', () => {
  roundTrip(cursor);
  const declaration = 'const scratch = [0]; ';
  assert.throws(() =>
    translator.translate(
      declaration + cursor.replace(declaration, ''),
      'javascript',
      'sql'
    )
  );
});
it('checks the current text vector width and element type after replacement', () => {
  roundTrip(lookup);
  for (const source of [
    lookup.replace('[i]', '[i + 1]'),
    lookup.replace('["a","b"]', '[1,2]'),
  ]) {
    assert.throws(() => translator.translate(source, 'javascript', 'sql'));
  }
});
