import { createGrammarTranslator } from '../translator.js';
import { formatMeta } from '../meta/notation.js';

const translator = createGrammarTranslator();

// Keep the tree for each runnable text. An incomplete tree is useful to
// inspect but must never become an executable program with guessed operands.
function inspect(current, source, language, recovered) {
  if (!source || !language) {
    return { meta: '' };
  }
  try {
    const { program } = current.parseFragment(source, language);
    return { program, meta: formatMeta(program, { nested: true }) };
  } catch {
    if (recovered) {
      return { meta: formatMeta(recovered, { nested: true }) };
    }
    const parts = current.parsePartial(source, language).parts.map((part) =>
      part.status === 'read'
        ? current.parseFragment(part.source, language).program
        : {
            kind: 'Untranslated',
            line: part.line,
            source: part.source.trimEnd(),
          }
    );
    return { meta: formatMeta({ kind: 'Fragment', parts }, { nested: true }) };
  }
}

function readPair(
  current,
  input,
  from,
  to,
  { fragment, allOrNothing, ...options }
) {
  if (!input.trim()) {
    return { text: input, lineMap: [], regionMap: [] };
  }
  if (allOrNothing) {
    const run = fragment ? current.translateFragment : current.translate;
    return { text: run(input, from, to, options) };
  }
  return current.translatePartial(input, from, to, { ...options, fragment });
}

export function inspectProgram({ input, from, rules }) {
  const current = rules ? translator.withRules(rules) : translator;
  const language =
    from === 'auto' && input.trim()
      ? current.detectLanguage(input)[0]?.id
      : from;
  if (!language) {
    throw new Error('Unknown language');
  }
  return { source: input, language, ...inspect(current, input, language) };
}

function pairOutput(translation, reverse) {
  const { text, lineMap, regionMap, errors, coverage } = translation;
  return {
    text,
    complete: translation.complete ?? true,
    errors: errors ?? [],
    coverage: coverage ?? 1,
    lineMap: reverse ? lineMap?.map(([a, b]) => [b, a]) : lineMap,
    regionMap: reverse
      ? regionMap?.map(({ source, target }) => ({
          source: target,
          target: source,
        }))
      : regionMap,
  };
}

// Maps always face left to right, regardless of which side was edited.
export function translatePair({ input, from, to, reverse, rules, ...options }) {
  const result = {};
  let current = translator;
  let translation;
  try {
    current = rules ? translator.withRules(rules) : translator;
    if (from === 'auto' && input.trim()) {
      result.detected = current.detectLanguage(input)[0]?.id;
      from = result.detected;
      if (!from) {
        throw new Error('Unknown language');
      }
    }
    translation = readPair(current, input, from, to, options);
    Object.assign(result, pairOutput(translation, reverse));
  } catch (error) {
    result.error = error.message;
  }
  const texts = [
    [input, from, translation?.recoveredProgram],
    [result.text ?? '', to],
  ];
  if (reverse) {
    texts.reverse();
  }
  result.views = texts.map(([source, language, recovered]) => {
    try {
      return {
        source,
        language,
        ...inspect(current, source, language, recovered),
      };
    } catch (error) {
      return { source, language, meta: '', error: error.message };
    }
  });
  return result;
}
