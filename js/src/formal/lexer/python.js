// Python plain and raw string literals. Backslashes still protect quotes in
// raw text, so the lexer scans delimiters before decoding the body here.
import { SyntaxError } from '../../translation/source-syntax.js';

const simple = {
  a: '\x07',
  b: '\b',
  f: '\f',
  n: '\n',
  r: '\r',
  t: '\t',
  v: '\v',
  '\\': '\\',
  '"': '"',
  "'": "'",
  '\n': '',
};

function escapedCharacter(escape, line) {
  const kind = escape[1];
  if (Object.hasOwn(simple, kind)) {
    return simple[kind];
  }
  if (/[0-7]/u.test(kind)) {
    return String.fromCodePoint(parseInt(escape.slice(1), 8));
  }
  if (kind === 'N') {
    throw new SyntaxError('Unsupported named Python Unicode escape', line);
  }
  if (!'xuU'.includes(kind)) {
    // Unknown escape sequences keep the backslash in Python strings.
    return escape;
  }
  const point = parseInt(escape.slice(2), 16);
  if (!(point <= 0x10ffff) || (point >= 0xd800 && point <= 0xdfff)) {
    throw new SyntaxError('Invalid Python Unicode escape', line);
  }
  return String.fromCodePoint(point);
}

function pythonText(raw, verbatim, line) {
  const normalized = raw.replace(/\r\n?/gu, '\n');
  if (verbatim) {
    return normalized;
  }
  return normalized.replace(
    /\\(?:[0-7]{1,3}|x[\da-fA-F]{2}|u[\da-fA-F]{4}|U[\da-fA-F]{8}|.)/gsu,
    (escape) => escapedCharacter(escape, line)
  );
}

export function pythonLiteral(lexer, readQuoted) {
  const opening = /^([rRuU]?)(["'])/u.exec(lexer.rest());
  if (!opening) {
    return false;
  }
  const [, prefix, quote] = opening;
  const start = lexer.index + prefix.length;
  const triple = lexer.source.startsWith(quote.repeat(3), start);
  const { raw, end } = readQuoted(lexer.source, start, quote, lexer.line, {
    triple,
    multiline: triple,
    python: true,
  });
  const value = pythonText(raw, prefix.toLowerCase() === 'r', lexer.line);
  const last = lexer.tokens.at(-1);
  // Python concatenates neighbouring literals on one logical line.
  // Decode each separately: an escape cannot extend into the next part.
  if (last?.type === 'text' && last.decoded && last.style === 'plain') {
    last.value += value;
    last.rawSpan[1] = end;
  } else {
    lexer.push('text', value, { quote, style: 'plain', decoded: true });
  }
  lexer.line += raw.split('\n').length - 1;
  lexer.index = end;
  return true;
}
