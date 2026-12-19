import { Link, Parser, formatNested } from 'links-notation';
import {
  parseGrammarLinks as parseNativeLinks,
  renderGrammarLinks as renderNativeLinks,
} from '../../../vendor/meta-language-grammar/src/grammar-links.js';

const root = 'grammar-document';
const read = (source) =>
  new Parser({ comments: false }).parse(source, { syntax: false });

// A named root folds indentation into child links in both notation parsers.
// Without it ordinary indentation expands to one path per descendant.
export function nestGrammarLinks(source) {
  return `${formatNested([new Link(root, read(source))])}\n`;
}

export function renderGrammarLinks(grammar) {
  return nestGrammarLinks(renderNativeLinks(grammar));
}

export function parseGrammarLinks(source) {
  if (!source.trimStart().startsWith(`${root}:`)) {
    return parseNativeLinks(source);
  }
  const [document, ...rest] = read(source);
  if (document?.id !== root || rest.length) {
    throw new Error('Expected a single grammar-document');
  }
  return parseNativeLinks(
    document.values.map((link) => link.format()).join('\n')
  );
}
