import { composeTreeSitterScanner } from './tree-sitter-native.mjs';

export function importDTreeSitterGrammar(source) {
  const grammar = JSON.parse(source);
  // Tree-sitter sets every valid_symbols flag during error recovery. This
  // sentinel is only queried in that mode and never consumes source text.
  if (
    grammar.externals.at(-1)?.name !== 'error_sentinel' ||
    JSON.stringify([grammar.extras, grammar.rules]).includes('"error_sentinel"')
  ) {
    throw new Error('Unexpected use of the D recovery sentinel');
  }
  grammar.externals.pop();
  // A recursive rule handles arbitrarily nested /+ +/ comments up to
  // the parser's resource limits, beyond the expanded upstream pattern.
  return composeTreeSitterScanner(grammar, 'd', 'comments');
}
