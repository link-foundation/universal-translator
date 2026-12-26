// Local Node.js companion only. The caller supplies a trusted parser file
// just as it would supply an initialized web-tree-sitter parser in JS.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Language, Parser } from 'web-tree-sitter';
import {
  importTreeSitterData,
  readTreeSitterData,
} from './tree-sitter-data.js';
import {
  readTreeSitterMapping,
  treeSitterCoverage,
  formatTreeSitterCoverage,
} from './tree-sitter-coverage.js';
import { createTreeSitterSyntax } from './tree-sitter-syntax.js';
import { reconstructConcrete } from '../translation/concrete-syntax.js';

export async function treeSitterRequest(request) {
  const { operation, grammar, nodeTypes, parserPath, source } = request;
  if (operation === 'import') {
    return importTreeSitterData(grammar, nodeTypes);
  }
  if (operation === 'write') {
    return reconstructConcrete(request.syntax);
  }
  const data = readTreeSitterData(grammar, nodeTypes);
  if (operation === 'export') {
    // Keep the original production order over transports that sort JSON keys.
    return {
      grammar: JSON.stringify(data.grammar),
      nodeTypes: JSON.stringify(data.nodeTypes),
    };
  }
  const mapping =
    request.mapping === undefined || request.mapping === null
      ? new Map()
      : readTreeSitterMapping(data.grammar, request.mapping);
  if (operation === 'coverage') {
    const report = treeSitterCoverage(data.grammar, mapping);
    return {
      ...report,
      mapping: Object.fromEntries(mapping),
      links: formatTreeSitterCoverage(report),
    };
  }
  if (operation !== 'read') {
    throw new Error('Unknown Tree-sitter operation');
  }
  const bytes = readFileSync(parserPath);
  await Parser.init();
  const parser = new Parser();
  try {
    const wasm = parserPath.endsWith('.gz') ? gunzipSync(bytes) : bytes;
    parser.setLanguage(await Language.load(wasm));
    return createTreeSitterSyntax(data.grammar, parser, mapping).read(source);
  } finally {
    parser.delete();
  }
}
