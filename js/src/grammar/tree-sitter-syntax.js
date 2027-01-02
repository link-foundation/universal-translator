import {
  byteOffsets,
  reconstructConcrete,
} from '../translation/concrete-syntax.js';
import { grammarConcrete } from './concrete.js';

// The published web-tree-sitter runtime indexes JavaScript strings in UTF-16.
// Convert once so the shared concrete writer receives UTF-8 byte ranges.
function concreteTree(node, context, field) {
  const { offsets, mapping, source } = context;
  const range = {
    start: offsets[node.startIndex],
    end: offsets[node.endIndex],
  };
  const token = { kind: node.type, field, ...range };
  if (node.isMissing) {
    return { type: 'missing', ...token };
  }
  if (node.isError) {
    return { type: 'error', ...token };
  }
  const relation = mapping.get(node.grammarType);
  // Treat a plain comment as one trivia token, including any anonymous
  // delimiters. Keep named children (e.g. doc comments) and error recovery.
  const comment =
    node.isExtra &&
    relation?.concept === 'Comment' &&
    !node.hasError &&
    !node.namedChildCount;
  if (comment && source.startsWith('\r\n', node.endIndex - 1)) {
    // The Python scanner includes the CR of CRLF. Leave it to layout.
    token.end--;
  }
  const children = comment
    ? []
    : node.children.map((child, index) =>
        concreteTree(child, context, node.fieldNameForChild(index) ?? undefined)
      );
  const leaf = { type: 'token', trivia: node.isExtra, ...token };
  if (comment) {
    leaf.kind = 'comment';
  }
  if (!node.isNamed && !children.length) {
    return leaf;
  }
  return {
    type: 'node',
    ...token,
    name: node.type,
    kind: node.grammarType,
    mapping: relation,
    children: children.length ? children : [leaf],
  };
}

/** Use a generated web-tree-sitter parser with the shared concrete writer. */
export function createTreeSitterSyntax(grammar, parser, mapping = new Map()) {
  const language = grammar.name;
  const generated = parser.language;
  if (!generated || (generated.name && generated.name !== language)) {
    throw new Error(
      `Load the generated Tree-sitter parser for ${language} first`
    );
  }
  return {
    read(source) {
      if (parser.language !== generated) {
        throw new Error(
          `This reader requires its original ${language} parser language`
        );
      }
      const tree = parser.parse(source);
      if (!tree) {
        throw new Error(`Tree-sitter failed to read ${language} source`);
      }
      try {
        const root = tree.rootNode;
        const outcome = {
          ok: !root.hasError,
          tree: concreteTree(root, {
            source,
            offsets: byteOffsets(source),
            mapping,
          }),
        };
        return grammarConcrete(source, language, outcome, []);
      } finally {
        tree.delete();
      }
    },
    write: reconstructConcrete,
  };
}
