export interface TreeSitterGrammarData {
  name: string;
  rules: Record<string, unknown>;
  externals?: Array<{ type: string; name?: string; value?: string }>;
  [property: string]: unknown;
}

export interface TreeSitterNodeType {
  type: string;
  named: boolean;
  [property: string]: unknown;
}

export declare function importTreeSitterData(
  grammarJson: string,
  nodeTypesJson: string
): { grammar: string; nodeTypes: string };

export declare function readTreeSitterData(
  grammarSource: string,
  nodeTypesSource: string
): { grammar: TreeSitterGrammarData; nodeTypes: TreeSitterNodeType[] };
