// Check the member registry independently of the profile refusal goldens.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createTranslator } from '../../js/src/index.js';
import {
  ontology,
  termsOf,
  termsUnder,
  librarySpellings,
} from '../../js/src/meta/ontology.js';
import { wholePrograms } from '../../scripts/parity/programs.mjs';

const translator = createTranslator();
const members = termsUnder('library-member');
const seen = new Set();
let bindings = 0;
for (const id of members) {
  const { keys } = ontology().get(id);
  const entries = keys.filter((row) => row.key === 'binding');
  assert.ok(
    keys.some((row) => row.key === 'means' && row.values.length) ||
      (!entries.length && termsUnder(id).length > 0),
    id
  );
  for (const {
    values: [form, word, ...languages],
  } of entries) {
    for (const language of languages.length ? languages : [undefined]) {
      assert.ok(
        librarySpellings(id, form, language).includes(word),
        [id, form, word, language].join(' ')
      );
      bindings++;
    }
  }
}
const examples = wholePrograms();
// Include the published inputs behind the conformance failures in this PR.
for (const page of [796, 1219, 7796, 9984, 10323, 12373, 18182, 18335, 18416]) {
  const file = `rosetta/${page}.json`;
  const task = JSON.parse(
    readFileSync(new URL(`../../examples/${file}`, import.meta.url), 'utf8')
  );
  for (const [language, source] of Object.entries({
    javascript: task.source,
    ...task.sources,
  })) {
    examples.push({ file, source, language });
  }
}
let checks = 0;
for (const { file, source, language } of examples) {
  const meta = translator.toMeta(source, language);
  const terms = termsOf(meta);
  // Target adaptation resolves scoped C++ names such as std::string::npos
  // before the support check. Inspect the same program a writer receives.
  for (const to of ['javascript', 'python', 'rust', 'go', 'elixir']) {
    if (to === language) {
      continue;
    }
    const unsupported = translator.unsupportedConceptsOfMeta(meta, to, {
      from: language,
    });
    const unknown = unsupported.filter(
      ({ concept }) => concept === 'unknown-member'
    );
    assert.deepEqual(
      unknown,
      [],
      `${file} (${language} -> ${to}) ${JSON.stringify(unknown)}`
    );
    checks++;
  }
  for (const term of members) {
    if (terms.has(term)) {
      seen.add(term);
    }
  }
}
console.log(
  members.length,
  'library terms,',
  bindings,
  'binding checks,',
  examples.length,
  'programs,',
  checks,
  'adaptations,',
  seen.size,
  'terms seen'
);
console.log([...seen].sort().join(' '));
