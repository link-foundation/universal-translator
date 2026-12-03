import type { Parser } from 'web-tree-sitter';
// @deno-types="../translation/concrete-syntax.d.ts"
import type { ConcreteSyntax } from '../translation/concrete-syntax.js';
// @deno-types="./tree-sitter-coverage.d.ts"
import type { TreeSitterMapping } from './tree-sitter-coverage.js';
// @deno-types="./tree-sitter-data.d.ts"
import type { TreeSitterGrammarData } from './tree-sitter-data.js';

export declare function createTreeSitterSyntax(
  grammar: TreeSitterGrammarData,
  parser: Parser,
  mapping?: TreeSitterMapping
): {
  read(source: string): ConcreteSyntax;
  write(syntax: ConcreteSyntax): string;
};
