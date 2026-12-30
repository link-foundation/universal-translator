import { bracedDelimiterEnd, hasNestedQuotes } from './lexer/interpolation.js';
import { decodeEscapes, SyntaxError, tokenize } from './lexer.js';
import { node, text } from '../meta/tree.js';
import { nestedParser } from '../translation/concrete-syntax.js';
import { inheritOrigin, sourceOrigin } from '../translation/source-origins.js';

export function parseTextLiteral(token, parent) {
  const { syntax } = parent;
  const style =
    token.quote === "'" && ['php', 'ruby'].includes(syntax.id)
      ? 'plain'
      : token.style;
  // Text read with doubled quotes (token.decoded) has no escapes.
  const decode = (raw) => (token.decoded ? raw : decodeEscapes(raw, syntax.id));
  if (style === 'plain' || !style) {
    return text(
      token.quote === "'" && syntax.id === 'php'
        ? token.value
        : decode(token.value)
    );
  }
  const parts = [];
  const start = literalProjection(token, syntax.id);
  for (const piece of splitInterpolation(
    token.value,
    style,
    syntax.id === 'nim'
  )) {
    if (typeof piece === 'string') {
      parts.push(text(decode(piece)));
    } else {
      const parser = fieldParser(parent, start, piece, style);
      const expression = parser.expression();
      while (parser.peek().type === 'newline') {
        parser.next();
      }
      if (parser.peek().type !== 'end') {
        throw new SyntaxError(
          `Unexpected "${parser.peek().value}" in interpolation`,
          token.line
        );
      }
      parts.push(expression);
    }
  }
  // `""` in Ruby or PHP is an empty text, not an empty interpolation.
  if (parts.length === 0) {
    return text('');
  }
  if (
    parts.length === 1 &&
    parts[0].kind === 'Text' &&
    syntax.id !== 'python'
  ) {
    return parts[0];
  }
  return node('Interpolation', { parts });
}

// Map both boundaries of each token back through the replacements made
// while reading the string. Offsets here use the lexer's UTF-16 units.
function projectReplacements(raw, transform) {
  const offsets = [0];
  let consumed = 0;
  const copyUntil = (end) => {
    while (consumed < end) {
      offsets.push(++consumed);
    }
  };
  const value = transform((at, width, length) => {
    copyUntil(at);
    consumed += width;
    for (let i = 0; i < length; i++) {
      offsets.push(consumed);
    }
  });
  copyUntil(raw.length);
  return { value, offsets };
}

function replacePairs(raw, pattern) {
  return projectReplacements(raw, (record) =>
    raw.replace(pattern, (pair, value, at) => {
      record(at, pair.length, value.length);
      return value;
    })
  );
}

function decodedLiteral(raw, prefix, language) {
  if (language === 'nim') {
    return prefix === 'fmt'
      ? replacePairs(raw, /"(")/gu)
      : projectReplacements(raw, (record) => decodeEscapes(raw, 'nim', record));
  }
  if (language === 'javascript' || language === 'typescript') {
    return projectReplacements(raw, (record) =>
      raw.replace(/\r\n?/gu, (match, at) => {
        record(at, match.length, 1);
        return '\n';
      })
    );
  }
  return undefined;
}

function literalProjection(token, language) {
  const source = sourceOrigin(token)?.source;
  if (!source || !token.rawSpan || !token.quote) {
    return undefined;
  }
  const [start, end] = token.rawSpan;
  const raw = source.slice(start, end);
  const quote = raw.indexOf(token.quote);
  if (quote < 0) {
    return undefined;
  }
  for (const width of [1, 3]) {
    const mark = token.quote.repeat(width);
    if (!raw.startsWith(mark, quote) || !raw.endsWith(mark)) {
      continue;
    }
    const base = start + quote + width;
    const content = raw.slice(quote + width, -width);
    if (content === token.value) {
      return (position) => base + position;
    }
    const mapped =
      token.decoded && decodedLiteral(content, raw.slice(0, quote), language);
    if (mapped && mapped.value === token.value) {
      return (position) => base + mapped.offsets[position];
    }
  }
  return undefined;
}

function fieldParser(parent, project, piece, style) {
  const { syntax, constructor: DialectParser } = parent;
  const innerSyntax = { ...syntax, variableSigil: '$' };
  const { code, start } = piece;
  const field =
    syntax.id === 'nim' && code.includes('\\')
      ? replacePairs(code, /\\([{}:])/gu)
      : { value: code };
  let tokens = tokenize(field.value, innerSyntax);
  if (hasNestedQuotes(style) && style !== 'hash-braces') {
    tokens = tokens.filter((item) => item.type !== 'comment');
  }
  if (project) {
    for (const token of tokens) {
      if (token.rawSpan) {
        token.rawSpan = token.rawSpan.map((offset) =>
          project(start + (field.offsets?.[offset] ?? offset))
        );
      }
    }
  }
  const inner = new DialectParser(tokens, innerSyntax);
  return project ? nestedParser(parent, inner, 0) : inner;
}

// Where an embedded expression starts and which bracket closes it.
const interpolationOpeners = {
  csharp: [['{', '}']],
  vb: [['{', '}']],
  kotlin: [['${', '}']],
  groovy: [['${', '}']],
  dart: [['${', '}']],
  braces: [['{', '}']],
  'dollar-braces': [['${', '}']],
  'quoted-dollar-braces': [['${', '}']],
  'hash-braces': [['#{', '}']],
  dollar: [
    ['${', '}'],
    ['{$', '}', '$'],
  ],
  'backslash-parentheses': [['\\(', ')']],
  'dollar-doubled': [['${', '}']],
  'dollar-parentheses': [['$(', ')']],
};
// Styles where $name embeds a variable.
const dollarStyles = new Set([
  'kotlin',
  'groovy',
  'dart',
  'dollar',
  'dollar-doubled',
  'dollar-parentheses',
]);

// Split interpolated text into literal strings and { code } pieces. Nested
// brackets inside the embedded expression are balanced, so "\(f(x))" works.
function splitInterpolation(value, style, nim) {
  const pieces = [];
  let literal = '';
  const flush = () => {
    if (literal) {
      pieces.push(literal);
    }
    literal = '';
  };
  let index = 0;
  while (index < value.length) {
    if (nim && value[index] === '\\') {
      literal += value[index++];
      continue;
    }
    const code = embeddedCode(value, index, style);
    if (code) {
      flush();
      pieces.push(code);
      index = code.end;
      continue;
    }
    const length = literalLength(value, index, style);
    // A doubled brace stands for one brace.
    literal +=
      length === 2 && value[index] !== '\\'
        ? value[index]
        : value.slice(index, index + length);
    index += length;
  }
  flush();
  return pieces;
}

// How many characters of literal text start at index: an escape sequence or
// a doubled brace counts as two.
function literalLength(value, index, style) {
  if (style === 'vb') {
    return ['""', '{{', '}}'].some((pair) => value.startsWith(pair, index))
      ? 2
      : 1;
  }
  if (value[index] === '\\' && style !== 'backslash-parentheses') {
    return 2;
  }
  if (
    (style === 'braces' || style === 'csharp') &&
    (value.startsWith('{{', index) || value.startsWith('}}', index))
  ) {
    return 2;
  }
  if (style === 'dollar-doubled' && value.startsWith('$$', index)) {
    return 2;
  }
  return value[index] === '\\' && !value.startsWith('\\(', index) ? 2 : 1;
}

// Code embedded in text at index, with the index just after it.
function embeddedCode(value, index, style) {
  if (literalLength(value, index, style) === 2) {
    return undefined;
  }
  const opener = interpolationOpeners[style].find(([open]) =>
    value.startsWith(open, index)
  );
  if (!opener) {
    const variable =
      dollarStyles.has(style) && /^\$[A-Za-z_]\w*/.exec(value.slice(index));
    return variable
      ? {
          code: variable[0].slice(1),
          start: index + 1,
          end: index + variable[0].length,
        }
      : undefined;
  }
  const [open, close, keep = ''] = opener;
  const end = hasNestedQuotes(style)
    ? bracedDelimiterEnd(value, index + open.length, close, style)
    : closingIndex(value, index + open.length, close);
  if (end === undefined) {
    throw new SyntaxError(
      close === ')' ? 'Unclosed "(" in text' : 'Unclosed "{" in text',
      0
    );
  }
  return {
    code: keep + value.slice(index + open.length, end - 1),
    start: index + open.length - keep.length,
    end,
  };
}

// The index just after the bracket that closes one already opened.
function closingIndex(value, start, close) {
  const inner = close === '}' ? '{' : '(';
  let depth = 1;
  let end = start;
  let quote;
  for (; end < value.length && depth > 0; end += 1) {
    const ch = value[end];
    if (quote) {
      if (ch === '\\') {
        end += 1;
      } else if (ch === quote) {
        quote = undefined;
      }
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else {
      depth += ch === inner ? 1 : ch === close ? -1 : 0;
    }
  }
  if (depth !== 0) {
    throw new SyntaxError(`Unclosed "${inner}" in text`, 0);
  }
  return end;
}

// In the ordinary call spelling, Nim decodes escapes before strformat
// sees the pattern. Leave user-defined fmt procedures as ordinary calls.
function nimTemplate(parser) {
  if (
    parser.syntax.id !== 'nim' ||
    !parser.is('(') ||
    parser.peek(1).type !== 'text' ||
    parser.peek(1).style !== 'plain' ||
    !parser.is(')', 2) ||
    !parser.tokens.some(
      (t, i, tokens) =>
        t.value === 'strformat' &&
        (tokens[i - 1]?.value === 'import' ||
          (tokens[i - 1]?.value === '/' &&
            tokens[i - 2]?.value === 'std' &&
            tokens[i - 3]?.value === 'import'))
    ) ||
    parser.tokens.some(
      (t, i, tokens) => t.value === 'fmt' && tokens[i - 1]?.value === 'proc'
    )
  ) {
    return undefined;
  }
  parser.expect('(');
  const template = parser.next();
  parser.expect(')');
  return parser.textLiteral(
    inheritOrigin(
      {
        ...template,
        style: 'braces',
        decoded: true,
        value: decodeEscapes(template.value, 'nim'),
      },
      template
    )
  );
}

// String.raw keeps the literal segments of a template, including backslashes.
// Substitution expressions still use the ordinary ECMAScript grammar.
function rawTemplate(parser) {
  if (
    !['javascript', 'typescript'].includes(parser.syntax.id) ||
    !parser.is('.', 0) ||
    !parser.is('raw', 1) ||
    parser.peek(2).type !== 'text' ||
    parser.peek(2).quote !== '`'
  ) {
    return undefined;
  }
  // Reject ambiguous bindings and writes to the intrinsic.
  const shadowed = parser.tokens.some(
    (token, i, tokens) =>
      token.type === 'name' &&
      token.value === 'String' &&
      !(
        tokens[i + 1]?.value === '.' &&
        tokens[i + 2]?.value === 'raw' &&
        tokens[i + 3]?.quote === '`'
      )
  );
  if (shadowed) {
    throw new SyntaxError('Expected unshadowed String.raw', parser.peek().line);
  }
  parser.expect('.');
  parser.expect('raw');
  const template = parser.next();
  return parser.textLiteral(
    inheritOrigin(
      {
        ...template,
        decoded: true,
        value: template.value.replace(/\r\n?/gu, '\n'),
      },
      template
    )
  );
}

export function builtinTemplate(parser, value) {
  if (value === 'String') {
    return rawTemplate(parser);
  }
  return value === 'fmt' ? nimTemplate(parser) : undefined;
}
