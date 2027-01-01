import { createGrammarTranslator } from '../translator.js';
import { formatMeta } from '../meta/notation.js';
import { sourceSyntax } from '../translation/source-syntax.js';
import { checkStyle } from '../translation/style.js';

const translator = createGrammarTranslator();

const empty = { meta: '', specializedMeta: '' };

function forms(current, source, language, program) {
  let parsed;
  try {
    parsed = current.toMeta(source, language, { form: 'specialized' });
  } catch {
    // Wrapped fragments and recovery have no standalone grammar parse.
    // Preserve only the original source, without the synthetic wrapper.
    parsed = {
      kind: 'SourceProgram',
      language,
      program,
      layout: program.layout ?? {
        kind: 'Layout',
        syntax: sourceSyntax(source, language, program),
      },
    };
  }
  const meta = program.layout ? program : { ...program, layout: parsed.layout };
  return {
    meta: formatMeta(meta, { nested: true, layout: true }),
    specializedMeta: formatMeta(parsed, {
      nested: true,
      layout: true,
      form: 'specialized',
    }),
  };
}

// An incomplete tree is useful to inspect but must never become executable.
function inspect(current, source, language, recovered) {
  if (!source || !language) {
    return empty;
  }
  let program;
  try {
    ({ program } = current.parseFragment(source, language));
  } catch {
    if (recovered) {
      return forms(current, source, language, recovered);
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
    return forms(current, source, language, { kind: 'Fragment', parts });
  }
  return { program, ...forms(current, source, language, program) };
}

function readPair(current, input, from, to, options) {
  if (!input.trim()) {
    checkStyle(options);
    return { text: input, lineMap: [], regionMap: [] };
  }
  return current.translatePartial(input, from, to, options);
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
      return { source, language, ...empty, error: error.message };
    }
  });
  return result;
}
