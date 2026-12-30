// @deno-types="./tree-sitter-data.d.ts"
import type { TreeSitterGrammarData } from './tree-sitter-data.js';

export type TreeSitterMapping = Map<
  string,
  { concept: string } | { surface: string } | { syntaxRole: string }
>;

export interface TreeSitterCoverage {
  language: string;
  concepts: Array<{ production: string; concept: string }>;
  surface: string[];
  syntax?: Array<{ production: string; syntaxRole: string }>;
  unmapped: string[];
}

export declare function readTreeSitterMapping(
  grammar: TreeSitterGrammarData,
  source: string
): TreeSitterMapping;

export declare function treeSitterCoverage(
  grammar: TreeSitterGrammarData,
  mapping: TreeSitterMapping
): TreeSitterCoverage;

export declare function formatTreeSitterCoverage(
  coverage: TreeSitterCoverage
): string;
