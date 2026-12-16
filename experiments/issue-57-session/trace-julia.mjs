import { Buffer } from 'node:buffer';

const kinds = new Set([
  'block_comment',
  'line_comment',
  'content',
  'escape_sequence',
  'string_interpolation',
  'prefixed_string_literal',
  'prefixed_command_literal',
]);

export function juliaScannerSpans(tree, source) {
  const bytes = Buffer.from(source);
  const spans = [];
  function visit(node) {
    if (kinds.has(node.kind)) {
      spans.push([node.kind, bytes.subarray(node.start, node.end).toString()]);
    }
    for (const child of node.children ?? []) {
      visit(child);
    }
  }
  visit(tree);
  return spans;
}
