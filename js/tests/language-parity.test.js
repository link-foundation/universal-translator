import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import contract from '../../data/conformance/reference.json' with { type: 'json' };
import { referencePrograms } from '../../examples/programs/native-programs.mjs';
import programs from '../../data/conformance/portable.json' with { type: 'json' };
import {
  createTranslator,
  checkEquivalence,
  reconstructConcrete,
} from '../src/index.js';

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

it('locks every registered profile and reference to the shared contract', () => {
  assert.deepEqual([...profiles].sort(), [...contract.profiles].sort());
  const references = Object.fromEntries(
    referencePrograms().map(({ file, language }) => [
      file.replaceAll('\\', '/'),
      language,
    ])
  );
  assert.deepEqual(
    Object.keys(references).sort(),
    Object.keys(contract.programs).sort()
  );
  for (const [file, { language, refusals }] of Object.entries(
    contract.programs
  )) {
    assert.equal(language, references[file], file);
    const available = new Set(profiles);
    for (const [concept, entries] of Object.entries(refusals)) {
      assert.ok(concept && entries.length, file);
      for (const id of entries) {
        assert.ok(
          available.delete(id),
          `${file}: duplicate or unknown profile ${id}`
        );
      }
    }
  }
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

it('preserves the specialized CST through shared forms on every profile', () => {
  for (const language of profiles) {
    const text = t.translate(programs.output, 'javascript', language);
    const specialized = t.toMeta(text, language, { form: 'specialized' });
    const generalized = t.generalizeMeta(specialized);
    for (const view of [specialized, generalized]) {
      assert.equal(reconstructConcrete(view.layout.syntax), text, language);
    }
    const target = t.specializeMeta(generalized, 'python', { from: language });
    assert.equal(
      t.emitMeta(target, 'python', { from: language }),
      t.translate(text, language, 'python'),
      language
    );
  }
});
