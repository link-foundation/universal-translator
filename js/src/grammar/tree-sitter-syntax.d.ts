import type { Parser } from 'web-tree-sitter';
import type { ConcreteSyntax } from '../translation/concrete-syntax.js';
import type { TreeSitterMapping } from './tree-sitter-coverage.js';
import type { TreeSitterGrammarData } from './tree-sitter-data.js';

export declare function createTreeSitterSyntax(
  grammar: TreeSitterGrammarData,
  parser: Parser,
  mapping?: TreeSitterMapping
): {
  read(source: string): ConcreteSyntax;
  write(syntax: ConcreteSyntax): string;
};
