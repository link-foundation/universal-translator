// Lossless source records for line-oriented readers and error recovery. These
// lexical leaves do not claim that an unsupported fragment parsed successfully.
import { byteOffsets, concreteSyntax } from './concrete-syntax.js';
import { commentOrigins, sourceOrigin } from './source-origins.js';

export class SyntaxError extends Error {
  constructor(message, line) {
    super(`${message} (line ${line})`);
    this.line = line;
  }
}

const lexemes = /[\p{L}\p{M}\p{N}_\u200c\u200d]+|[^\s]/gu;

function lineStarts(source) {
  return [
    0,
    ...Array.from(source.matchAll(/\n/gu), (match) => match.index + 1),
  ];
}

function sourceProductions(source, tree, starts, offsets, comments) {
  const result = [];
  const record = (concept, origin) => {
    if (origin?.source === source) {
      // Lifted instructions can be discontiguous. Separate views avoid
      // claiming that intervening instructions belong to the same concept.
      const lines = [...new Set(origin.lines)].sort((a, b) => a - b);
      for (let index = 0; index < lines.length; index += 1) {
        const first = lines[index];
        let last = first;
        while (lines[index + 1] === last + 1) {
          last = lines[++index];
        }
        if (starts[first] !== undefined) {
          if (concept === 'Comment' && first === last) {
            const begin = starts[first];
            const line = source
              .slice(begin, starts[first + 1])
              .replace(/\r?\n$/u, '');
            const content = line.trimStart();
            if (content) {
              comments.set(
                begin + line.length - content.length,
                begin + line.length
              );
            }
          }
          result.push({
            kind: 'Production',
            rule: 'source-lines',
            concept,
            start: offsets[starts[first]],
            end: offsets[starts[last + 1] ?? source.length],
          });
        }
      }
    }
  };
  const visit = (value) => {
    if (!value || typeof value !== 'object') {
      return;
    }
    record(value.kind, sourceOrigin(value));
    // Header notes are grouped as strings, with their origins on the list.
    for (const key of ['comments', 'mainComments']) {
      for (const origin of commentOrigins(value[key])) {
        record('Comment', origin);
      }
    }
    Object.values(value).forEach(visit);
  };
  visit(tree);
  return result;
}

export function sourceSyntax(source, language, tree, parts) {
  const starts = lineStarts(source);
  const offsets = byteOffsets(source);
  // A parsed comment owns its whole line except indentation and the line
  // ending. Do not interpret punctuation in other tokens as a comment.
  const comments = new Map();
  const productions = sourceProductions(
    source,
    tree,
    starts,
    offsets,
    comments
  );
  const tokens = [];
  let position = 0;
  for (const match of source.matchAll(lexemes)) {
    const start = match.index;
    if (start < position) {
      continue;
    }
    const end = comments.get(start);
    const type = /^[\p{L}\p{M}\p{N}_]/u.test(match[0]) ? 'word' : 'symbol';
    position = end ?? start + match[0].length;
    tokens.push({ type: end ? 'comment' : type, rawSpan: [start, position] });
  }
  const syntax = concreteSyntax(source, language, tokens);
  syntax.productions = productions;
  if (parts) {
    for (const part of parts) {
      const start = offsets[starts[part.start] ?? source.length];
      const end = offsets[starts[part.end] ?? source.length];
      if (part.status === 'read') {
        syntax.productions.push({
          kind: 'Production',
          rule: 'fragment',
          concept: part.kind,
          start,
          end,
        });
      } else {
        syntax.errors.push({
          kind: 'Error',
          start,
          end,
          message: part.message,
        });
      }
    }
  }
  return syntax;
}

export const sourceTree = (source, language, tree) => ({
  kind: 'SourceProgram',
  language,
  syntax: sourceSyntax(source, language, tree),
});
