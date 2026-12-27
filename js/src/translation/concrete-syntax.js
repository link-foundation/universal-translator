// A concrete tree owns every source byte. Grammar productions are views over
// its token stream; semantic nodes can change without changing that record.
import { sourceLocator, withOrigin } from './source-origins.js';
import { byteOffsets } from './source-spans.js';
export { byteOffsets } from './source-spans.js';

// Observe the grammar's existing methods, including dialect overrides. Only
// nodes reachable from the accepted parse become productions in the CST.
export function concreteParser(parser, source) {
  return observeParser(parser, sourceLocator(source));
}

// Nested expression parsers share the source index of the enclosing parse.
const observers = new WeakMap();

// Iterative binary folds produce a node for each prefix, while the method
// observer below only sees the last one.
export function recordBinary(parser, start, node) {
  if (node?.kind === 'Binary') {
    observers.get(parser)?.record('binary', start, node);
  }
}

export function nestedParser(parent, parser, base) {
  const locate = observers.get(parent)?.locate;
  if (!locate || base === undefined) {
    return parser;
  }
  for (const item of parser.tokens) {
    if (item.rawSpan) {
      item.rawSpan = item.rawSpan.map((offset) => base + offset);
    }
  }
  return observeParser(parser, locate).parser;
}

function observeParser(parser, locate) {
  for (const token of parser.tokens) {
    if (token.rawSpan) {
      withOrigin(token, locate(...token.rawSpan));
    }
  }
  const locations = new WeakMap();
  function record(key, start, result) {
    if (result?.kind && !locations.has(result)) {
      let a = start;
      let b = parser.position - 1;
      while (a <= b && !parser.tokens[a]?.rawSpan) {
        a++;
      }
      while (b >= a && !parser.tokens[b]?.rawSpan) {
        b--;
      }
      const first = parser.tokens[a];
      const last = parser.tokens[b];
      if (a <= b) {
        locations.set(result, {
          rule: String(key),
          start: first.rawSpan[0],
          end: last.rawSpan[1],
        });
        withOrigin(result, locate(first.rawSpan[0], last.rawSpan[1]));
      }
    }
  }
  const methods = new Map();
  const proxy = new Proxy(parser, {
    get(target, key, receiver) {
      const value = Reflect.get(target, key, receiver);
      if (typeof value !== 'function' || key === 'constructor') {
        return value;
      }
      if (!methods.has(key)) {
        methods.set(key, (...args) => {
          const start = target.position;
          const result = value.apply(receiver, args);
          record(key, start, result);
          return result;
        });
      }
      return methods.get(key);
    },
  });
  observers.set(proxy, { locate, record });
  return { parser: proxy, locations };
}

function productions(tree, locations, offsets) {
  const result = [];
  const visit = (value) => {
    if (!value || typeof value !== 'object') {
      return;
    }
    const location = locations.get(value);
    if (location) {
      result.push({
        kind: 'Production',
        rule: location.rule,
        concept: value.kind,
        start: offsets[location.start],
        end: offsets[location.end],
      });
    }
    Object.values(value).forEach(visit);
  };
  visit(tree);
  return result;
}

// Token boundaries use the lexer's string offsets; the public CST uses UTF-8
// byte ranges, matching Meta Language and tree-sitter across both runtimes.
export function concreteSyntax(
  source,
  language,
  tokens,
  tree,
  locations = new WeakMap()
) {
  const offsets = byteOffsets(source);
  const children = [];
  let position = 0;
  const append = (kind, type, start, end) => {
    if (end > start) {
      children.push({
        kind,
        type,
        start: offsets[start],
        end: offsets[end],
        text: source.slice(start, end),
      });
    }
  };
  for (const token of tokens) {
    if (!token.rawSpan) {
      continue;
    }
    const [start, end] = token.rawSpan;
    append('Trivia', 'layout', position, start);
    append('Token', token.type, start, end);
    position = end;
  }
  append('Trivia', 'layout', position, source.length);
  const views = productions(tree, locations, offsets);
  // Some dialects store a comment as text on the following statement.
  // Give its token a lexical view when there is no separate grammar node.
  const covered = new Set(
    views.filter((p) => p.concept === 'Comment').map((p) => p.start)
  );
  for (const { type, start, end } of children) {
    if (type === 'comment' && !covered.has(start)) {
      views.push({
        kind: 'Production',
        rule: 'lexical-comment',
        concept: 'Comment',
        start,
        end,
      });
    }
  }
  return {
    kind: 'ConcreteSyntax',
    language,
    unit: 'utf8',
    start: 0,
    end: offsets[source.length],
    children,
    productions: views,
    errors: [],
  };
}

export const reconstructConcrete = (syntax) =>
  syntax.children.map((child) => child.text).join('');
