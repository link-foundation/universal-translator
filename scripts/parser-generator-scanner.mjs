import { Parser } from 'links-notation';
import { createGrammarWorkspace, grammarEngine } from '../js/src/index.js';
import { percentEncodeLinksText as encode } from '../vendor/meta-language-grammar/src/grammar-links.js';

export function parts(text) {
  const [document, ...rest] = new Parser({ comments: false }).parse(text, {
    syntax: false,
  });
  if (document?.id !== 'grammar-document' || rest.length) {
    throw new Error('Expected a single parser grammar document');
  }
  return document.values;
}
const literal = (word) => `(literal ${encode(word)})`;
export const rule = (name, body, kind = 'silent') =>
  `(rule ${name} ${kind} ${body.replace(/\s+/gu, ' ')})`;

// Compare significant digits against the exact bounds before converting a
// 64-bit number through the host's floating-point representation.
export function boundedDigits(max, base, digit, boundary) {
  const limit = max.toString(base);
  const width = Array(limit.length).fill(digit).join(' ');
  const higher = [];
  for (let i = 0; i < limit.length; i++) {
    const n = parseInt(limit[i], base);
    if (n === base - 1) {
      continue;
    }
    const prefix = i === 0 ? '' : literal(limit.slice(0, i));
    const end = Math.min(9, base - 1);
    const decimal = n < end ? `(range ${n + 1} ${end})` : '';
    const hex = base === 16 ? '(range A F) (range a f)' : '';
    higher.push(`(seq ${prefix} (class plain ${decimal} ${hex}))`);
  }
  const check = higher.length
    ? `(not (choice ordered ${higher.join(' ')}))`
    : 'empty';
  return `(seq (and ${digit}) (repeat0 (literal 0))
    (choice ordered
      (seq (not (seq ${width})) (repeat0 ${digit}) ${boundary})
      (seq ${check} ${width} ${boundary})))`;
}

// Parser-generator terminals must all resolve before applying substitutions.
export function bindTerminals(
  id,
  links,
  scanner,
  substitutions,
  extensions = []
) {
  const workspace = createGrammarWorkspace();
  const entry = { id, language: id, format: 'links' };
  const grammar = workspace.import({ ...entry, source: links }).grammar;
  for (const name of scanner.values[2].values.slice(1)) {
    if (!grammar.rule(name.id)) {
      throw new Error(`Unbound ${id} token ${name.id}`);
    }
  }
  for (const extension of extensions) {
    workspace.import({ ...entry, ...extension });
  }
  return grammarEngine.renderGrammarLinks(
    workspace.compose(substitutions, entry)
  );
}
