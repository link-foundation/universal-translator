import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import programs from '../../data/conformance/portable.json' with { type: 'json' };
import { createTranslator, checkEquivalence } from '../src/index.js';

const t = createTranslator();
const profiles = [...t.languages(), ...t.naturalLanguages()].flatMap(
  ({ id, versions = [] }) => [
    id,
    ...versions.map(({ version }) => `${id}@${version}`),
  ]
);

it('has distinct conformance targets and a nonempty portable contract', () => {
  assert.equal(new Set(profiles).size, profiles.length);
  assert.ok(profiles.length && Object.keys(programs).length);
});

for (const [feature, source] of Object.entries(programs)) {
  it(`preserves ${feature} across every registered reader, writer and edition`, () => {
    for (const to of profiles) {
      const result = checkEquivalence(t, { source, from: 'javascript', to });
      assert.ok(result.translation.trim(), to);
      assert.ok(
        result.equivalent,
        `${feature} → ${to}: ${JSON.stringify(result.differences)}`
      );
    }
  });
}

it('detects a changed result even when both sides parse', () => {
  const result = checkEquivalence(t, {
    source: programs.arithmetic,
    from: 'javascript',
    to: 'python',
    translation: 'print(2 + 3 * 5)',
  });
  assert.equal(result.equivalent, false);
});

it('preserves the case of printed booleans in Ada', () => {
  const result = checkEquivalence(t, {
    source: 'console.log(7 < 9);',
    from: 'javascript',
    to: 'ada',
  });
  assert.match(result.translation, /To_Lower \(Boolean'Image/u);
  assert.ok(result.equivalent);
});
