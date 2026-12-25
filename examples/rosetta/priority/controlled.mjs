// The examples use the public vocabulary and sentence templates directly.
// Never derive an independent input from an engine's generated translation.
import { createHash } from 'node:crypto';
import { juliaSource } from './julia.mjs';
import { perlSource } from './perl.mjs';
import { phpSource, phpProfiles } from './php.mjs';
import { rSource } from './r.mjs';
import { rubySource } from './ruby.mjs';
import { luaProfiles, luaSource } from './lua.mjs';
import { ecmaSource, ecmaProfiles } from './ecmascript.mjs';
import { naturalLanguage } from '../../../js/src/natural/catalog.js';

const headings = new Set([
  'function',
  'function-without-parameters',
  'for',
  'for-stepped',
  'if',
  'else',
  'while',
]);

function renderer(id) {
  const language = naturalLanguage(id);
  const [opening, closing] = language.quotes;
  const separator = `${language.listSeparator} `;
  const and = language.listAnd ? ` ${language.listAnd} ` : separator;

  function fill(key, slots) {
    const template = language.templates[key]?.[0];
    if (!template) {
      throw new Error(`Missing ${id} template for ${key}`);
    }
    const used = new Set();
    const result = template.replace(/\{([\w-]+)\}/gu, (_, slot) => {
      if (!Object.hasOwn(slots, slot)) {
        throw new Error(`Missing ${key}.${slot}`);
      }
      used.add(slot);
      return value(slots[slot]);
    });
    if (used.size !== Object.keys(slots).length) {
      throw new Error(`Unused slot in ${id} ${key}`);
    }
    return result;
  }

  function value([key, data]) {
    switch (key) {
      // The controlled vocabulary expresses both quotients as division.
      // Keep the distinction in the fixture tree for formal inputs.
      case 'integer-divide':
        return `(${fill('divide', data)})`;
      case 'literal-name':
        return `__ut_literal_${data}`;
      case 'name':
        // Variable names are private to each fixture. Runtime calls use the
        // profile's own spelling of their neutral, hyphenated operation.
        return data
          .split('-')
          .map((word) => language.lexicon[word] ?? word)
          .join(language.nameJoiner);
      case 'number':
        return data;
      case 'bool':
        return data ? language.true : language.false;
      case 'text':
        return (
          opening + data.replaceAll(closing, () => closing + closing) + closing
        );
      case 'items':
        return data.map(value).join(separator);
      case 'params':
        return data.length === 1
          ? value(data[0])
          : data.slice(0, -1).map(value).join(separator) +
              and +
              value(data.at(-1));
      default:
        return `(${fill(key, data)})`;
    }
  }

  return (rows) =>
    rows
      .map(([indent, key, slots]) => {
        const sentence = fill(key, slots);
        const end = headings.has(key)
          ? language.blockEnd
          : language.sentenceEnd;
        return `${
          '  '.repeat(indent) +
          sentence.charAt(0).toUpperCase() +
          sentence.slice(1) +
          end
        }\n`;
      })
      .join('');
}

// controlled.jsonl digests cover these independent inputs in this order.
// Keep new catalogue entries visible as missing until their fixtures are verified.
const controlledProfiles = [
  'arabic',
  'bengali',
  'chinese',
  'dutch-gellish',
  'dutch',
  'english-ace',
  'english-asd-ste100',
  'english-basic-english',
  'english-british',
  'english-e-prime',
  'english-gellish',
  'english-globish',
  'english-plain-language',
  'english-sbvr',
  'english-special-english',
  'english',
  'french',
  'german',
  'gujarati',
  'hausa',
  'hindi',
  'indonesian',
  'italian',
  'japanese',
  'korean',
  'marathi',
  'minimal-arabic',
  'minimal-bengali',
  'minimal-chinese',
  'minimal-dutch',
  'minimal-english',
  'minimal-french',
  'minimal-german',
  'minimal-gujarati',
  'minimal-hausa',
  'minimal-hindi',
  'minimal-indonesian',
  'minimal-italian',
  'minimal-japanese',
  'minimal-korean',
  'minimal-marathi',
  'minimal-persian',
  'minimal-polish',
  'minimal-portuguese',
  'minimal-punjabi',
  'minimal-russian',
  'minimal-spanish',
  'minimal-swahili',
  'minimal-tagalog',
  'minimal-tamil',
  'minimal-telugu',
  'minimal-thai',
  'minimal-turkish',
  'minimal-ukrainian',
  'minimal-urdu',
  'minimal-vietnamese',
  'persian',
  'polish',
  'portuguese',
  'punjabi',
  'russian',
  'spanish',
  'swahili',
  'tagalog',
  'tamil',
  'telugu',
  'thai',
  'turkish',
  'ukrainian',
  'urdu',
  'vietnamese',
];
const renderers = new Map(controlledProfiles.map((id) => [id, renderer(id)]));

export const recipeProfiles = [
  ...renderers.keys(),
  ...ecmaProfiles,
  ...luaProfiles,
  'ruby',
  ...phpProfiles,
  'perl',
  'r',
  'julia',
];

export function sentences(rows, id) {
  return renderers.get(id)(rows);
}

export const controlledFile = new URL('./controlled.jsonl', import.meta.url);

const digest = (text) =>
  createHash('sha256').update(text, 'utf8').digest('hex');

export function expand(rows) {
  if (!Array.isArray(rows) || !rows.length) {
    throw new Error('Empty controlled program');
  }
  const sources = Object.fromEntries(
    [...renderers.keys()].map((id) => [id, sentences(rows, id)])
  );
  for (const id of ecmaProfiles) {
    sources[id] = ecmaSource(rows, id);
  }
  for (const id of luaProfiles) {
    sources[id] = luaSource(rows, id);
  }
  sources.ruby = rubySource(rows);
  for (const id of phpProfiles) {
    sources[id] = phpSource(rows, id);
  }
  sources.perl = perlSource(rows);
  sources.r = rSource(rows);
  sources.julia = juliaSource(rows);
  return { sources, sha256: digest(JSON.stringify(sources)) };
}

const selected = new Set(recipeProfiles);
const verified = new WeakSet();

// Only skip repeated expansion for the coverage count after digest validation.
export const verifiedInput = (test, id) =>
  verified.has(test.sources) && selected.has(id);

// Keep only the current page expanded. Inventory and the checker both read
// every language for a page together. Avoid keeping 40,000 strings resident.
export function attachControlled(contracts, lines) {
  const remaining = new Set(
    [...contracts]
      .filter(([, test]) => test.scope === 'priority')
      .map(([id]) => id)
  );
  let current;
  let documents;
  for (const line of lines) {
    const { pageid, revision, pythonSha256, sha256, rows } = JSON.parse(line);
    if (!remaining.delete(pageid)) {
      throw new Error(`Duplicate or unexpected controlled page ${pageid}`);
    }
    const test = contracts.get(pageid);
    if (
      revision !== test.revision ||
      digest(test.sources.python) !== pythonSha256
    ) {
      throw new Error(`Stale controlled page ${pageid}`);
    }
    for (const id of recipeProfiles) {
      if (Object.hasOwn(test.sources, id)) {
        throw new Error(`Duplicate ${id} input on ${pageid}`);
      }
      Object.defineProperty(test.sources, id, {
        enumerable: true,
        get() {
          if (current !== pageid) {
            const result = expand(rows);
            if (result.sha256 !== sha256) {
              throw new Error(`Changed controlled text on ${pageid}`);
            }
            verified.add(test.sources);
            documents = result.sources;
            current = pageid;
          }
          return documents[id];
        },
      });
    }
  }
  if (remaining.size) {
    throw new Error(`Missing controlled pages ${[...remaining].join(', ')}`);
  }
}
