import { translatePair } from '../src/live/translate-pair.js';
import {
  languageEntries,
  removedChoiceChanges,
} from '../../examples/universal-app/src/languages.js';
import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import {
  createTranslator,
  languageVocabulary,
  naturalVocabulary,
  unregisterLanguageVersion,
  unregisterNaturalLanguage,
} from '../src/index.js';
import {
  loadSavedStandards,
  removeStandard,
  saveStandard,
  savedStandards,
} from '../src/live/saved-standards.js';

for (const [group, closest, vocabulary, edits, unregister] of [
  [
    'programming',
    'python@2',
    languageVocabulary,
    [
      ['functionKeyword', 'fn'],
      ['operators.and', '&&'],
    ],
    (id) => unregisterLanguageVersion(...id.split('@')),
  ],
  [
    'natural',
    'english-british',
    naturalVocabulary,
    [
      ['value:true', 'Yep'],
      ['value:false', 'Nope'],
    ],
    unregisterNaturalLanguage,
  ],
]) {
  it(`edits a custom ${group} standard in place and reloads its descendants`, () => {
    let text;
    const storage = {
      getItem: () => text,
      setItem: (_, value) => {
        text = value;
      },
    };
    const save = (base, name, changes) =>
      saveStandard(storage, {
        closest: base,
        group,
        name,
        entries: changes.map(([concept, word]) => ({ concept, words: [word] })),
      });
    const parent = save(closest, 'My edition', [edits[0]]);
    const child = save(parent, 'Derived edition', []);
    try {
      assert.equal(save(parent, 'My edition', [edits[1]]), parent);
      assert.deepEqual(
        savedStandards(storage).map(({ id }) => id),
        [parent, child]
      );
      assert.deepEqual(
        vocabulary(child).find((entry) => entry.concept === edits[1][0])?.words,
        [edits[1][1]]
      );
      const before = text;
      assert.throws(() => removeStandard(storage, parent), /extends/u);
      assert.throws(() => save(child, 'My edition', []), /Circular/u);
      assert.equal(text, before);
      unregister(child);
      unregister(parent);
      assert.deepEqual(loadSavedStandards(storage), []);
      for (const [concept, word] of edits) {
        assert.deepEqual(
          vocabulary(child).find((entry) => entry.concept === concept)?.words,
          [word]
        );
      }
    } finally {
      removeStandard(storage, child);
      removeStandard(storage, parent);
    }
    assert.deepEqual(savedStandards(storage), []);
  });
}

it('falls back only for pickers using the removed standard', () => {
  const id = 'english-custom';
  const state = {
    from: id,
    to: 'python',
    input: id,
    commentLanguage: id,
    identifierFrom: id,
  };
  assert.deepEqual(removedChoiceChanges(state, { id, fallback: 'english' }), {
    from: 'english',
    commentLanguage: 'english',
    identifierFrom: 'english',
  });
  assert.equal(
    removedChoiceChanges(state, { id: 'english-other', fallback: 'english' }),
    undefined
  );
});

it('offers Spoken Python after editing its print spelling and reloading', () => {
  let text;
  const storage = {
    getItem: () => text,
    setItem: (_, value) => {
      text = value;
    },
  };
  const save = (closest, spelling) =>
    saveStandard(storage, {
      closest,
      group: 'programming',
      name: 'Spoken Python',
      entries: languageVocabulary(closest).map((entry) =>
        entry.concept === 'print.line' ? { ...entry, words: [spelling] } : entry
      ),
    });
  const id = save('python', 'say');
  try {
    assert.equal(id, 'python@spoken-python');
    assert.equal(save(id, 'tell'), id);
    unregisterLanguageVersion('python', 'spoken-python');
    assert.deepEqual(loadSavedStandards(storage), []);
    const python = languageEntries(createTranslator()).find(
      (entry) => entry.id === 'python'
    );
    assert.ok(python.versions.some((version) => version.id === id));
    const result = translatePair({
      from: id,
      to: 'javascript',
      input: 'tell("Hi")\n',
    });
    assert.equal(result.text.trim(), 'console.log("Hi");');
  } finally {
    removeStandard(storage, id);
  }
});
