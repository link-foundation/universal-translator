import { createGrammarTranslator } from '../../../js/src/translator.js';
import { formatMeta } from '../../../js/src/meta/notation.js';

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
    const { text, lineMap, regionMap, errors, coverage } = translation;
    Object.assign(result, {
      text,
      errors,
      coverage,
      lineMap: reverse ? lineMap?.map(([a, b]) => [b, a]) : lineMap,
      regionMap: reverse
        ? regionMap?.map(({ source, target }) => ({
            source: target,
            target: source,
          }))
        : regionMap,
    });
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
