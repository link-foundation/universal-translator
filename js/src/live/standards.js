// Stateless counterpart to the app's Standards tab. Return the updated
// Links Notation to the caller, who decides when to store it or reuse it.
import { readFileSync } from 'node:fs';
import { languageVocabulary } from '../formal/vocabulary.js';
import { isNaturalLanguage, naturalLanguage } from '../natural/catalog.js';
import {
  addDefinition,
  createStandard,
  defineWord,
  expandWord,
  knownForm,
  naturalVocabulary,
  readDefinitionCache,
  readStandard,
  standardEntries,
  wikidataLanguageCodes,
  wikidataLookup,
  writeDefinitionCache,
  writeStandard,
} from '../natural/standards.js';
import {
  saveStandard,
  removeStandard,
  savedStandards,
  standardsText,
} from './saved-standards.js';

export function editVocabulary(items, { language, name, entries, remove }) {
  // The same storage interface as the browser, scoped to this request.
  let output = standardsText(items);
  const storage = {
    getItem: () => output,
    setItem: (_, text) => {
      output = text;
    },
  };
  if (remove !== undefined) {
    removeStandard(storage, remove);
  }
  let id = language;
  if (entries !== undefined) {
    id = saveStandard(storage, {
      closest: language,
      group: isNaturalLanguage(language) ? 'natural' : 'programming',
      name: name ?? '',
      entries,
    });
  }
  const vocabulary =
    id &&
    (isNaturalLanguage(id) ? naturalVocabulary(id) : languageVocabulary(id));
  return { id, vocabulary, standards: savedStandards(storage), output };
}

function wordLookup({ definitions, online }, language) {
  const cache = readDefinitionCache(
    readFileSync(
      new URL(
        '../../../data/definitions/wikidata-english.lino',
        import.meta.url
      ),
      'utf8'
    )
  );
  if (definitions) {
    for (const [key, values] of readDefinitionCache(definitions)) {
      cache.set(key, values);
    }
  }
  const code =
    wikidataLanguageCodes[naturalLanguage(language).base ?? language];
  const offline = (word) => cache.get(`${code}:${word}`) ?? [];
  const lookup =
    online === true ? wikidataLookup({ cache, interval: 200 }) : offline;
  return { cache, lookup };
}

export async function editWords(request) {
  const { language = 'english', word, definition } = request;
  const standard = request.standard
    ? readStandard(request.standard)
    : createStandard({ id: `${language}-words`, language });
  let result;
  let definitions;
  if (definition !== undefined) {
    addDefinition(standard, word, definition);
  } else if (word && !knownForm(standard, word)) {
    const { cache, lookup } = wordLookup(request, standard.language);
    result = await defineWord(standard, word, { lookup });
    definitions = writeDefinitionCache(cache);
  }
  return {
    entries: standardEntries(standard),
    expansion:
      word && knownForm(standard, word)
        ? expandWord(standard, word)
        : undefined,
    output: writeStandard(standard),
    definitions,
    result,
  };
}
