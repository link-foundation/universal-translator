import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import { createTranslator, checkEquivalence } from '../src/index.js';

const t = createTranslator();
const source = `class Jar {
  constructor(size) { this.count = size; }
  grow(step) { this.count = this.count + step; }
  value() { return this.count; }
}
const box = new Jar(8);
box.grow(2);
console.log(box.value());`;

it('preserves field and parameter names separately in all natural profiles', () => {
  for (const { id: to } of t.naturalLanguages()) {
    const result = checkEquivalence(t, { source, from: 'javascript', to });
    assert.ok(
      result.equivalent,
      `${to}: ${JSON.stringify(result.differences)}`
    );
  }
});
it('rejects invalid members and requires a distinct field for each input', () => {
  const words = t.translate(source, 'javascript', 'english');
  assert.match(words, /“Jar”/u);
  assert.throws(
    () => t.toMeta(words.replace('“Jar”', '“not a name”'), 'english'),
    /member name/u
  );
  assert.throws(
    () => t.toMeta(words.replace(/.*object-field.*\n/u, ''), 'english'),
    /one field/u
  );
});
