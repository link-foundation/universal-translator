// The words a wording places before a slot govern its grammatical case, while
// names and constants keep their neutral identity. The same inflection tables
// serve reading and writing.
import { literalNamePrefix } from './tokens.js';
import { grammarOf } from './vocabulary.js';

const grammar = (language) => grammarOf(language.base ?? language.id);

// The case governed by the longest declared phrase that ends right before the
// slot at `index` of a compiled template; a slot follows no phrase at the start
// of a template or after another slot.
export function slotCase(language, template, index) {
  const { governs } = grammar(language);
  const words = [];
  for (let at = index - 1; at >= 0 && template[at].type === 'word'; at -= 1) {
    words.unshift(template[at].value.toLowerCase());
  }
  for (let from = 0; from < words.length; from += 1) {
    const grammaticalCase = governs.get(words.slice(from).join(' '));
    if (grammaticalCase) {
      return grammaticalCase;
    }
  }
  return undefined;
}

export function inflect(word, language, grammaticalCase) {
  const rules = grammar(language);
  const form = rules.caseForms.get(grammaticalCase)?.get(word);
  if (form) {
    return form;
  }
  const endings = [...(rules.caseEndings.get(grammaticalCase) ?? [])].sort(
    ([a], [b]) => b.length - a.length
  );
  for (const [from, to] of endings) {
    if (word.endsWith(from)) {
      return word.slice(0, -from.length) + to;
    }
  }
  return word;
}

export function lemma(word, language, grammaticalCase) {
  const candidates = [
    language.true,
    language.false,
    ...Object.values(language.lexicon),
  ];
  return (
    candidates.find(
      (candidate) =>
        candidate !== word &&
        inflect(candidate, language, grammaticalCase) === word
    ) ?? word
  );
}

// A name joined from several words keeps its spelling: without the part of
// speech of each word, inflecting every part would garble verbs such as the
// first part of "является-простое".
export function agree(tokens, language, grammaticalCase) {
  grammaticalCase ??= 'nominative';
  return tokens.map((token) =>
    token.reference && !token.grammaticalCase
      ? {
          ...token,
          grammaticalCase,
          value:
            String(token.value).includes(language.nameJoiner) ||
            String(token.value).startsWith(literalNamePrefix)
              ? token.value
              : inflect(String(token.value), language, grammaticalCase),
        }
      : token
  );
}

export function normalize(tokens, language, grammaticalCase) {
  return tokens.map((token) => {
    if (
      token.type !== 'word' ||
      token.value.includes(language.nameJoiner) ||
      token.value.startsWith(literalNamePrefix)
    ) {
      return token;
    }
    const value = lemma(token.value.toLowerCase(), language, grammaticalCase);
    return { ...token, value, folded: value.toLowerCase() };
  });
}
