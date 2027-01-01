// Rule-based lexer. One set of token rules serves every language; the
// language description only decides which comment markers, quotes and
// layout rules (indentation, line ends) apply.

import { closureClause, macroValues } from './rattle-macros.js';
import { powerSymbol } from './power.js';
import { asciiLowercase } from '../meta/names.js';
import { rocqReals } from './rocq-runtime.js';
import { objectiveCRuntimeHeader } from './dialects/objc.js';
import { blockCommentEnd } from '../translation/comment-syntax.js';
import { SyntaxError } from '../translation/source-syntax.js';
import { bracedDelimiterEnd, hasNestedQuotes } from './lexer/interpolation.js';
import { goHexReal } from './lexer/hex-real.js';
import { zigText } from './lexer/zig.js';
import { pythonLiteral } from './lexer/python.js';
import { regexLiteral } from './lexer/regex.js';
import { sourceLocator, withOrigin } from '../translation/source-origins.js';

export { SyntaxError };

function interpolationScanner(language, style) {
  return language === 'lean' && style === 'braces' ? 'lean' : style;
}

export function rubyDelimiterEnd(source, start, delimiter) {
  return bracedDelimiterEnd(source, start, delimiter, 'hash-braces');
}

// Parameter expansions can nest, for example a length inside an array index.
const bashClosers = new Map([
  ['(', ')'],
  ['{', '}'],
]);
export function bashDelimiterEnd(source, start, delimiter) {
  const pending = [delimiter];
  for (let index = start; index < source.length; index += 1) {
    const character = source[index];
    const context = pending.at(-1);
    if (character === '\\' && context !== "'") {
      index += 1;
    } else if (character === (context === 'ansi' ? "'" : context)) {
      pending.pop();
      if (!pending.length) {
        return index + 1;
      }
    } else if (')}"'.includes(context)) {
      const next = source[index + 1];
      if (character === '$' && bashClosers.has(next)) {
        pending.push(bashClosers.get(next));
        index += 1;
      } else if (context === ')') {
        if (character === '$' && next === "'") {
          pending.push('ansi');
          index += 1;
        } else if ('("\''.includes(character)) {
          pending.push(character === '(' ? ')' : character);
        }
      }
    }
  }
  return undefined;
}

const symbols = [
  '...',
  '..<',
  '..=',
  '===',
  '!==',
  '**',
  '//=',
  '//',
  '<<',
  '>>',
  '::',
  '->',
  '=>',
  ':=',
  '==',
  '!=',
  '~=',
  '<=',
  '>=',
  '&&',
  '||',
  '++',
  '--',
  '+=',
  '-=',
  '*=',
  '/=',
  '%=',
  '..',
  '{',
  '}',
  '(',
  ')',
  '[',
  ']',
  ';',
  ',',
  '.',
  ':',
  '+',
  '-',
  '*',
  '/',
  '%',
  '<',
  '>',
  '=',
  '!',
  '&',
  '|',
  '?',
  '$',
  '#',
  '@',
  '\\',
];

const escapes = {
  n: '\n',
  t: '\t',
  r: '\r',
  0: '\0',
  x00: '\0',
  '\\': '\\',
  '"': '"',
  "'": "'",
  '`': '`',
  $: '$',
};

// Rust char literals contain exactly one Unicode scalar. A hex byte
// escape is restricted to ASCII, while braced Unicode permits separators.
export function rustCharacter(raw) {
  if (/^[^\\\r\n\t]$/u.test(raw)) {
    return /^[\uD800-\uDFFF]$/u.test(raw) ? undefined : raw;
  }
  if (/^\\[nrt0\\'"]$/u.test(raw)) {
    return escapes[raw[1]];
  }
  if (/^\\x[0-7][a-fA-F0-9]$/u.test(raw)) {
    return String.fromCodePoint(parseInt(raw.slice(2), 16));
  }
  if (/^\\u\{[a-fA-F0-9][a-fA-F0-9_]*\}$/u.test(raw)) {
    const digits = raw.slice(3, -1).replaceAll('_', '');
    const point = parseInt(digits, 16);
    if (
      digits.length <= 6 &&
      point <= 0x10ffff &&
      !(point >= 0xd800 && point <= 0xdfff)
    ) {
      return String.fromCodePoint(point);
    }
  }
  return undefined;
}

// C strings mix UTF-8 scalars with literal octets written as \xNN.
// Keep one code unit per octet, like the byte literal reader.
function utf8Bytes(text) {
  return Array.from(new globalThis.TextEncoder().encode(text), (byte) =>
    String.fromCharCode(byte)
  ).join('');
}

function cString(raw, verbatim, line) {
  const value = verbatim
    ? utf8Bytes(raw)
    : raw.replace(
        /\\(?:\n[ \t\n]*|x[\da-fA-F]{2}|u\{[\da-fA-F_]*\}|.)|[^\\]+/gsu,
        (part) =>
          part.startsWith('\\x')
            ? rustString(part, line, true)
            : utf8Bytes(rustString(part, line))
      );
  if (value.includes('\0')) {
    throw new SyntaxError('NUL in Rattle C string', line);
  }
  return value;
}

// A Rust line continuation drops the following ASCII indentation, including
// blank lines. Consume escapes in order so an escaped backslash stays literal.
export function rustString(raw, line, bytes = false) {
  return raw.replace(
    /\\(?:\n[ \t\n]*|x[\da-fA-F]{2}|u\{[\da-fA-F_]*\}|.)/gsu,
    (escape) => {
      if (escape[1] === '\n') {
        return '';
      }
      if (bytes && escape[1] === 'x' && escape.length === 4) {
        return String.fromCharCode(parseInt(escape.slice(2), 16));
      }
      const value =
        bytes && escape[1] === 'u' ? undefined : rustCharacter(escape);
      if (value === undefined) {
        throw new SyntaxError('Invalid Rust text escape', line);
      }
      return value;
    }
  );
}

// These readers support grouping in the integer part. Keep the separate
// exponent, fraction and radix rules of Go, Rust, JS, TS and Python below.
const singleGroup = /^\d(?:_?\d)*(?:\.\d+)?(?:[eE][+-]?\d+)?/u;
const repeatedGroup = /^\d(?:_*\d)*(?:\.\d+)?(?:[eE][+-]?\d+)?/u;
const decimalGrouping = new Map([
  ['cpp', /^\d(?:'?\d)*(?:\.\d+)?(?:[eE][+-]?\d+)?/u],
  ...[
    'ada',
    'crystal',
    'elixir',
    'groovy',
    'julia',
    'nim',
    'perl',
    'php',
    'ruby',
    'zig',
  ].map((id) => [id, singleGroup]),
  ...['csharp', 'd', 'dart', 'java', 'kotlin', 'swift'].map((id) => [
    id,
    repeatedGroup,
  ]),
]);

// A Go rune is an integer code point. Octal and two-digit hexadecimal
// escapes in rune literals denote individual bytes, even outside ASCII.
function goRune(raw) {
  if (/^[^\\\n\0]$/u.test(raw)) {
    const point = raw.codePointAt(0);
    return point >= 0xd800 && point <= 0xdfff ? undefined : point;
  }
  if (/^\\[abfnrtv\\']$/u.test(raw)) {
    return (
      { a: 7, b: 8, f: 12, v: 11 }[raw[1]] ?? escapes[raw[1]].codePointAt(0)
    );
  }
  if (/^\\[0-3][0-7]{2}$/u.test(raw)) {
    return parseInt(raw.slice(1), 8);
  }
  if (/^\\(?:x[\da-fA-F]{2}|u[\da-fA-F]{4}|U[\da-fA-F]{8})$/u.test(raw)) {
    const point = parseInt(raw.slice(2), 16);
    if (point <= 0x10ffff && !(point >= 0xd800 && point <= 0xdfff)) {
      return point;
    }
  }
  return undefined;
}

// Text between quotes. Most languages escape with a backslash; Pascal, Ada,
// Fortran and Visual Basic write a quote inside text as two quotes instead,
// and keep backslashes as they are.
function readQuoted(
  source,
  start,
  quote,
  line,
  { doubled, triple, multiline, python }
) {
  const delimiter = triple ? quote.repeat(3) : quote;
  let index = start + delimiter.length;
  let raw = '';
  while (index < source.length) {
    if (source.startsWith(delimiter, index)) {
      if (!doubled || source[index + 1] !== quote) {
        break;
      }
      raw += quote;
      index += 2;
    } else if (source[index] === '\\' && !doubled) {
      const width = python && source.startsWith('\\\r\n', index) ? 3 : 2;
      raw += source.slice(index, index + width);
      index += width;
    } else {
      if (source[index] === '\n' && !multiline) {
        throw new SyntaxError('Unterminated text literal', line);
      }
      raw += source[index];
      index += 1;
    }
  }
  if (index >= source.length) {
    throw new SyntaxError('Unterminated text literal', line);
  }
  return { raw, end: index + delimiter.length };
}

export function decodeEscapes(raw, language, record) {
  let pattern = /\\(u\{[0-9a-fA-F]+\}|u0000|x00|.)/g;
  if (language === 'javascript' || language === 'typescript') {
    // Normalize source line endings before decoding escaped CR. Consume a
    // continuation in the same pass as escaped backslashes so parity matters.
    raw = raw.replace(/\r\n?/gu, '\n');
    pattern = /\\(u\{[0-9a-fA-F]+\}|u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|[\s\S])/g;
  } else if (language === 'lua' || language === 'cpp') {
    pattern = /\\(000|u\{[0-9a-fA-F]+\}|u0000|x00|.)/g;
  }
  return raw.replace(pattern, (match, code, at) => {
    const decoded = decodeEscape(code);
    record?.(at, match.length, decoded.length);
    return decoded;
  });
}

function decodeEscape(code) {
  if (/[\n\u2028\u2029]/u.test(code)) {
    return '';
  }
  if (code.startsWith('u{')) {
    return String.fromCodePoint(parseInt(code.slice(2, -1), 16));
  }
  if (
    (code.startsWith('u') && code.length === 5) ||
    (code.startsWith('x') && code.length === 3)
  ) {
    return String.fromCharCode(parseInt(code.slice(1), 16));
  }
  return escapes[code === '000' ? '0' : code] ?? code;
}

// Concrete syntax: the text of a comment keeps its inner whitespace. Only
// the one space that usually follows the marker and the spaces before the
// line end are dropped.
export function commentText(raw) {
  return raw.replace(/^ /, '').replace(/\s+$/, '');
}

// A block comment keeps its lines. Continuation lines lose the indentation
// of the comment itself, so they keep their place relative to it.
export function blockCommentText(raw, column) {
  const lines = raw.split('\n');
  const outdent = new RegExp(`^[ \\t]{0,${column}}`);
  const text = [
    lines[0],
    ...lines.slice(1).map((line) => line.replace(outdent, '')),
  ].join('\n');
  return lines.length > 1 ? commentText(text) : text.trim();
}

export function tokenize(source, syntax) {
  const tokens = new Lexer(source, syntax).run();
  if (syntax.id === 'rattle' && syntax.preserveBorrows) {
    return macroValues(tokens, source);
  }
  if (
    syntax.id !== 'rocq' ||
    !syntax.header ||
    source.startsWith(syntax.header)
  ) {
    return tokens;
  }
  // Runtime recognition follows lexical tokens, so native layout and comments
  // may vary while names, operators and quoted values must remain identical.
  const expected = new Lexer(syntax.header, { ...syntax, header: undefined })
    .run()
    .filter((token) => !['newline', 'comment', 'end'].includes(token.type));
  let position = 0;
  const comments = [];
  for (const token of expected) {
    while (['newline', 'comment'].includes(tokens[position]?.type)) {
      if (tokens[position].type === 'comment') {
        comments.push(tokens[position]);
      }
      position += 1;
    }
    const actual = tokens[position];
    if (
      !actual ||
      ['type', 'value', 'quote', 'style', 'decoded'].some(
        (key) => actual[key] !== token[key]
      )
    ) {
      return tokens;
    }
    position += 1;
  }
  return [...comments, ...tokens.slice(position)];
}

// Reads one token kind at a time. Each reader returns true when it consumed
// input at the current position; the first reader that does wins.
class Lexer {
  constructor(source, syntax) {
    this.source = source;
    this.syntax = syntax;
    this.tokens = [];
    // PHP documents start in output mode; tagless code snippets keep their
    // existing implicit code mode. Markup cannot begin a PHP expression.
    this.phpOutside = syntax.id === 'php' && /^\s*</.test(source);
    this.index =
      !this.phpOutside && syntax.header && source.startsWith(syntax.header)
        ? syntax.header.length
        : 0;
    if (
      syntax.id === 'rocq' &&
      this.index &&
      source.startsWith(`\n${rocqReals}`, this.index)
    ) {
      this.index += 1 + rocqReals.length;
    }
    this.line = source.slice(0, this.index).split('\n').length;
    this.lineStart = true;
    this.indentation = [0];
    this.blockDepths = [];
    this.depth = 0; // open brackets; newlines inside them are not significant
    const power = powerSymbol(syntax.id);
    this.symbols = [
      ...(syntax.preserveBorrows
        ? ['<<=', '>>=', '&=', '|=', '^=', '~', '@', '$']
        : []),
      ...(syntax.symbols ?? []),
      ...(power ? [power] : []),
      ...(['rust', 'rattle'].includes(syntax.id) ? ['^'] : []),
      ...symbols,
    ];
    this.readers = [
      () => this.newline(),
      () => this.space(),
      () => this.blockComment(),
      () => this.lineComment(),
      () => regexLiteral(this),
      () => this.directive(),
      () => this.goLiteral(),
      () => this.rattleLifetime(),
      () => this.rawName(),
      () => this.rustLiteral(),
      () => this.zigIdentifier(),
      () => this.text(),
      () => this.number(),
      () => this.name(),
      () => this.sigil(),
      () => this.symbol(),
    ];
  }

  run() {
    while (this.index < this.source.length) {
      if (this.lineStart && this.syntax.blocks === 'indentation') {
        this.indent();
      }
      if (this.phpMode()) {
        continue;
      }
      const start = this.index;
      const first = this.tokens.length;
      this.readers.some((read) => read());
      for (const token of this.tokens.slice(first)) {
        token.rawSpan = [start, this.index];
      }
    }
    if (this.tokens.length && this.tokens.at(-1).type !== 'newline') {
      this.push('newline', '\n');
    }
    if (this.syntax.blocks === 'indentation') {
      this.placeBlocks(0);
    }
    this.push('end', '');
    return this.tokens;
  }

  // Code and literal output share block scope across PHP mode changes.
  // Strings/block comments consume their own contents before this is called.
  phpMode() {
    if (this.syntax.id !== 'php') {
      return false;
    }
    if (!this.phpOutside && this.source.startsWith('?>', this.index)) {
      const start = this.index;
      this.index += 2;
      // A close tag terminates a statement, including an echo shorthand.
      this.push('symbol', ';', { rawSpan: [start, this.index] });
      this.index += /^(?:\r\n|\n|\r)/.exec(this.rest())?.[0].length ?? 0;
      this.line += this.source.slice(start, this.index).split('\n').length - 1;
      this.phpOutside = true;
      return true;
    }
    if (!this.phpOutside) {
      return false;
    }
    const start = this.index;
    const opening = /<\?(?:php(?=[ \t\r\n]|$)|=)/gi;
    opening.lastIndex = start;
    const match = opening.exec(this.source);
    const stop = match?.index ?? this.source.length;
    if (stop > start) {
      this.push('inlineText', this.source.slice(start, stop), {
        rawSpan: [start, stop],
      });
      this.line += this.source.slice(start, stop).split('\n').length - 1;
      this.push('newline', '\n');
    }
    this.index = match ? stop + match[0].length : stop;
    if (match) {
      this.phpOutside = false;
      if (match[0] === '<?=') {
        this.push('name', 'echo', { rawSpan: [stop, this.index] });
      }
    }
    return true;
  }

  push(type, value, extra = {}) {
    this.tokens.push({ type, value, line: this.line, ...extra });
  }

  rest() {
    return this.source.slice(this.index);
  }

  // Offside rule: compare the width of a code line with the open blocks.
  // Empty lines and comment lines do not open or close blocks: a comment
  // line is placed when the next code line shows which block it is in.
  indent() {
    this.lineStart = false;
    const width = /^[ \t]*/.exec(this.rest())[0].length;
    const next = this.source[this.index + width];
    if (next === undefined || '\r\n'.includes(next) || this.depth > 0) {
      return;
    }
    if (this.startsComment(this.index + width)) {
      this.pending ??= [];
      this.pending.push({ at: this.tokens.length, width });
      return;
    }
    this.placeBlocks(width);
    if (width !== this.indentation.at(-1)) {
      throw new SyntaxError('Inconsistent indentation', this.line);
    }
  }

  startsComment(index) {
    const markers = [this.syntax.lineComment, this.syntax.blockComment?.[0]];
    return markers.some(
      (marker) => marker && this.source.startsWith(marker, index)
    );
  }

  // Open or close blocks up to a code line of this width. Comment lines
  // before it go into the new block when it opens one; when it closes
  // blocks, the comments indented deeper than it stay in the block they
  // follow, and the others go after the closed blocks.
  placeBlocks(width) {
    const pending = this.pending ?? [];
    this.pending = undefined;
    const start = pending[0]?.at ?? this.tokens.length;
    const comments = this.tokens.splice(start);
    let inside = comments.length;
    if (width <= this.indentation.at(-1)) {
      const outer = pending.find((comment) => comment.width <= width);
      inside = outer ? outer.at - start : comments.length;
    }
    if (width > this.indentation.at(-1)) {
      this.indentation.push(width);
      this.push('indent', width);
      inside = 0;
    }
    this.tokens.push(...comments.slice(0, inside));
    while (width < this.indentation.at(-1)) {
      this.indentation.pop();
      this.push('dedent', width);
    }
    this.tokens.push(...comments.slice(inside));
  }

  newline() {
    // Join only an immediate backslash-newline outside literals and comments.
    // Keep the first physical line's indentation for the logical statement.
    if (this.syntax.id === 'python' && this.source[this.index] === '\\') {
      const continuation = /^\\\r?\n/u.exec(this.rest());
      if (
        !continuation ||
        this.index + continuation[0].length === this.source.length
      ) {
        throw new SyntaxError('Invalid Python line continuation', this.line);
      }
      this.index += continuation[0].length;
      this.line += 1;
      return true;
    }
    if (this.syntax.id === 'fortran' && this.source[this.index] === '&') {
      const continuation = /^&[ \t]*\r?\n[ \t]*&?/u.exec(this.rest());
      if (continuation) {
        this.index += continuation[0].length;
        this.line += 1;
        return true;
      }
    }
    if (this.source[this.index] !== '\n') {
      return false;
    }
    const last = this.tokens.at(-1);
    if (this.depth === 0 && last && last.type !== 'newline') {
      this.push('newline', '\n', { blank: 0 });
    } else if (this.depth === 0 && last?.type === 'newline') {
      // Concrete syntax: count the empty lines between two statements.
      last.blank += 1;
    }
    this.line += 1;
    this.index += 1;
    this.lineStart = true;
    return true;
  }

  space() {
    if (!/\s/.test(this.source[this.index])) {
      return false;
    }
    this.index += 1;
    return true;
  }

  // Text up to the end of the line, or of the source.
  untilLineEnd() {
    const end = this.source.indexOf('\n', this.index);
    return end < 0 ? this.source.length : end;
  }

  // The line comment marker here: Lua skips a first line that starts with
  // "#" (a #! line), and fixed-form Fortran comments out a line with C or *
  // in its first column (`C     Hello World`, not `c = 1`).
  commentMarker() {
    const { id, lineComment } = this.syntax;
    if (id === 'lua' && this.index === 0 && this.source[0] === '#') {
      return '#';
    }
    if (
      id === 'fortran' &&
      (this.index === 0 || this.source[this.index - 1] === '\n')
    ) {
      const line = this.source.slice(this.index, this.untilLineEnd());
      const fixed = /^([Cc*])(?![^ \t\r])(?![ \t]*[=(])/.exec(line);
      if (fixed) {
        return fixed[1];
      }
    }
    if (id === 'php' && this.source[this.index] === '#') {
      return '#';
    }
    return lineComment;
  }

  lineComment() {
    const marker = this.commentMarker();
    if (
      !this.source.startsWith(marker, this.index) ||
      // Bash: ${#a[@]} is the length of a, not a comment.
      (this.syntax.id === 'bash' && this.source[this.index - 1] === '{')
    ) {
      return false;
    }
    let stop = this.untilLineEnd();
    // Leave both bytes of CRLF outside the comment's concrete range.
    if (this.source[stop - 1] === '\r') {
      stop--;
    }
    if (this.syntax.id === 'php') {
      const closing = this.source.indexOf('?>', this.index);
      if (closing >= 0 && closing < stop) {
        stop = closing;
      }
    }
    const start = this.index + marker.length;
    this.pushComment(commentText(this.source.slice(start, stop)), {
      span: [start, stop],
    });
    this.index = stop;
    return true;
  }

  // A comment after code on the same line stays a trailing comment.
  pushComment(text, extra = {}) {
    const last = this.tokens.at(-1);
    const trailing =
      last !== undefined &&
      last.line === this.line &&
      !['newline', 'indent', 'dedent'].includes(last.type);
    // A trailing comment keeps the spaces that separate it from the code.
    const gap = /[ \t]*$/.exec(this.source.slice(0, this.index))[0];
    this.push('comment', text, {
      ...extra,
      ...(trailing ? { trailing: gap || ' ' } : {}),
    });
  }

  // Columns from the start of the current line.
  column() {
    return this.index - (this.source.lastIndexOf('\n', this.index - 1) + 1);
  }

  blockComment() {
    let [open, close] = this.syntax.blockComment ?? [];
    // Lua long brackets must close with the same number of equals signs.
    if (this.syntax.id === 'lua' && this.source.startsWith('--[', this.index)) {
      const bracket = /^--\[(=*)\[/u.exec(this.rest());
      if (bracket) {
        open = bracket[0];
        close = `]${bracket[1]}]`;
      }
    }
    if (!open || !this.source.startsWith(open, this.index)) {
      return false;
    }
    const scanned = blockCommentEnd(
      this.source,
      this.index,
      [open, close],
      this.syntax.nestedComments,
      this.syntax.commentStrings
    );
    if (!scanned.closed) {
      throw new SyntaxError('Unterminated comment', this.line);
    }
    const end = scanned.end - close.length;
    const text = this.source.slice(this.index + open.length, end);
    this.pushComment(blockCommentText(text, this.column()), {
      block: true,
      span: [this.index + open.length, end],
    });
    this.line += text.split('\n').length - 1;
    this.index = end + close.length;
    return true;
  }

  // Preprocessor lines and supported SQLite shell commands.
  directive() {
    if (
      this.syntax.id === 'sql' &&
      this.column() === 0 &&
      /^\.(?:separator|output|print)\b/u.test(this.rest())
    ) {
      const stop = this.untilLineEnd();
      const command = this.source.slice(this.index, stop);
      this.push('directive', command.replace(/[ \t\r]+$/u, ''));
      this.index = stop;
      return true;
    }
    // This known header alternative defines the same scalar type on both
    // runtimes. Arbitrary conditional code still requires preprocessing.
    if (
      this.syntax.id === 'objc' &&
      this.source.startsWith(objectiveCRuntimeHeader, this.index) &&
      /^(?:\r?\n|$)/.test(
        this.source.slice(this.index + objectiveCRuntimeHeader.length)
      )
    ) {
      this.push('directive', objectiveCRuntimeHeader);
      this.index += objectiveCRuntimeHeader.length;
      this.line += objectiveCRuntimeHeader.split('\n').length - 1;
      return true;
    }
    if (
      this.syntax.lineComment === '#' ||
      !/^#\s*(include|import)/.test(this.rest())
    ) {
      return false;
    }
    const stop = this.untilLineEnd();
    this.push('directive', this.source.slice(this.index, stop).trim());
    this.index = stop;
    return true;
  }

  goLiteral() {
    if (this.syntax.id !== 'go') {
      return false;
    }
    const quote = this.source[this.index];
    if (quote === "'") {
      const { raw, end } = readQuoted(
        this.source,
        this.index,
        quote,
        this.line,
        {}
      );
      const point = goRune(raw);
      if (point === undefined) {
        throw new SyntaxError('Invalid Go rune literal', this.line);
      }
      this.push('number', String(point));
      this.index = end;
      return true;
    }
    if (quote !== '`') {
      return false;
    }
    const end = this.source.indexOf(quote, this.index + 1);
    if (end < 0) {
      throw new SyntaxError('Unterminated Go raw string', this.line);
    }
    const value = this.source.slice(this.index + 1, end).replaceAll('\r', '');
    this.push('text', value, { quote, decoded: true });
    this.line += value.split('\n').length - 1;
    this.index = end + 1;
    return true;
  }

  rattleLifetime() {
    if (!this.syntax.preserveBorrows || this.source[this.index] !== "'") {
      return false;
    }
    const lifetime = /^'[A-Za-z_]\w*(?![\w'])/u.exec(this.rest())?.[0];
    if (!lifetime) {
      return false;
    }
    this.push('name', lifetime);
    this.index += lifetime.length;
    return true;
  }

  rawName() {
    if (
      this.syntax.id !== 'rattle' ||
      !this.source.startsWith('r#', this.index)
    ) {
      return false;
    }
    const name = /^r#[\p{Alphabetic}_][\p{Alphabetic}\p{N}_]*(?:!(?!=))?/u.exec(
      this.rest()
    );
    if (!name) {
      return false;
    }
    const value = name[0];
    this.push('name', value, { span: [this.index, this.index + value.length] });
    this.index += value.length;
    return true;
  }

  rustLiteral() {
    const character = this.source[this.index];
    if (!['rust', 'rattle'].includes(this.syntax.id)) {
      return false;
    }
    if (
      this.syntax.id === 'rattle' &&
      /^[bc](?:r#*)?"|^b'/u.test(this.rest())
    ) {
      this.index++;
      return this.rustText(
        this.source[this.index] === 'r',
        character === 'c' ? 'cString' : 'bytes'
      );
    }
    if (character === 'r' || character === '"') {
      return this.rustText(character === 'r');
    }
    if (character !== "'") {
      return false;
    }
    if (
      this.source.startsWith("'static", this.index) &&
      !/[\w']/u.test(this.source[this.index + 7] ?? '')
    ) {
      this.push('name', "'static");
      this.index += 7;
      return true;
    }
    const { raw, end } = readQuoted(
      this.source,
      this.index,
      character,
      this.line,
      {}
    );
    const value = rustCharacter(raw);
    if (value === undefined) {
      throw new SyntaxError('Invalid Rust character literal', this.line);
    }
    this.push('text', value, { quote: character, decoded: true });
    this.index = end;
    return true;
  }

  rustText(verbatim, kind = 'text') {
    const bytes = kind === 'bytes';
    const quote = verbatim ? '"' : this.source[this.index];
    let raw;
    let end;
    if (verbatim) {
      const marker = /^r(#*)"/u.exec(this.source.slice(this.index));
      if (!marker) {
        return false;
      }
      if (marker[1].length > 255) {
        throw new SyntaxError('Invalid Rust raw string delimiter', this.line);
      }
      const start = this.index + marker[0].length;
      const closing = `"${marker[1]}`;
      const stop = this.source.indexOf(closing, start);
      if (stop < 0) {
        throw new SyntaxError('Unterminated Rust raw string', this.line);
      }
      raw = this.source.slice(start, stop);
      end = stop + closing.length;
    } else {
      ({ raw, end } = readQuoted(this.source, this.index, quote, this.line, {
        multiline: quote === '"',
      }));
    }
    raw = raw.replaceAll('\r\n', '\n');
    if (raw.includes('\r')) {
      throw new SyntaxError('Bare carriage return in Rust text', this.line);
    }
    if (bytes && /\P{ASCII}/u.test(raw)) {
      throw new SyntaxError('Non-ASCII Rust byte literal', this.line);
    }
    const value =
      kind === 'cString'
        ? cString(raw, verbatim, this.line)
        : verbatim
          ? raw
          : rustString(raw, this.line, bytes);
    if (quote === "'" && (value.length !== 1 || /[\n\t]/u.test(raw))) {
      throw new SyntaxError('Invalid Rust byte literal', this.line);
    }
    this.push(kind, value, { quote, decoded: true });
    this.line += raw.split('\n').length - 1;
    this.index = end;
    return true;
  }

  zigIdentifier() {
    if (this.syntax.id !== 'zig' || !this.source.startsWith('@"', this.index)) {
      return false;
    }
    const { raw, end } = readQuoted(
      this.source,
      this.index + 1,
      '"',
      this.line,
      {}
    );
    let value;
    try {
      value = zigText(raw);
    } catch {
      throw new SyntaxError('Invalid Zig identifier', this.line);
    }
    if (!value || value.includes('\0')) {
      throw new SyntaxError('Invalid Zig identifier', this.line);
    }
    this.push('name', value, {
      quote: '"',
      decoded: true,
      span: [this.index + 2, end - 1],
    });
    this.index = end;
    return true;
  }

  text() {
    if (this.syntax.id === 'python' && pythonLiteral(this, readQuoted)) {
      return true;
    }
    const character = this.source[this.index];
    // A prefix such as Python's f or Nim's fmt marks an interpolated literal.
    const prefixed = (this.syntax.interpolation ?? []).find(
      ({ prefix }) =>
        prefix &&
        this.source.startsWith(prefix, this.index) &&
        this.syntax.quotes.includes(this.source[this.index + prefix.length])
    )?.prefix;
    if (!prefixed && !this.syntax.quotes.includes(character)) {
      return false;
    }
    const start = prefixed ? this.index + prefixed.length : this.index;
    const quote = this.source[start];
    const doubled =
      Boolean(this.syntax.doubledQuotes) ||
      (this.syntax.id === 'nim' && prefixed === 'fmt');
    const triple =
      this.syntax.id === 'python' &&
      this.source.startsWith(quote.repeat(3), start);
    const style = interpolationStyle(this.syntax, quote, prefixed);
    const rawGml = this.syntax.id === 'gml' && !prefixed;
    const { raw, end } = this.quotedText(
      start,
      quote,
      doubled,
      triple,
      rawGml,
      style
    );
    // Doubled quotes are already read, so the text has no escapes left.
    const identifier = this.syntax.id === 'sql' && quote !== "'";
    const value = this.literalValue(raw);
    this.push(identifier ? 'name' : 'text', value, {
      quote,
      style,
      decoded: doubled || rawGml,
    });
    this.line += raw.split('\n').length - 1;
    this.index = end;
    return true;
  }

  literalValue(raw) {
    if (this.syntax.id !== 'fortran' || !raw.includes('\n')) {
      return raw;
    }
    const value = raw.replace(/&[ \t]*\r?\n[ \t]*&/gu, '');
    if (value.includes('\n')) {
      throw new SyntaxError('Unterminated text literal', this.line);
    }
    return value;
  }

  quotedText(start, quote, doubled, triple, rawGml, style) {
    // SQLite bracketed names end at the first closing bracket.
    const bracket = this.syntax.id === 'sql' && quote === '[';
    if (rawGml || bracket) {
      const end = this.source.indexOf(bracket ? ']' : quote, start + 1);
      if (end < 0) {
        throw new SyntaxError(
          bracket
            ? 'Unterminated SQL identifier'
            : 'Unterminated GameMaker text literal',
          this.line
        );
      }
      return { raw: this.source.slice(start + 1, end), end: end + 1 };
    }
    const scanner = interpolationScanner(this.syntax.id, style);
    if (hasNestedQuotes(scanner)) {
      const end = bracedDelimiterEnd(this.source, start + 1, quote, scanner);
      if (end === undefined) {
        throw new SyntaxError(
          `Unterminated ${this.syntax.label} text literal`,
          this.line
        );
      }
      return { raw: this.source.slice(start + 1, end - 1), end };
    }
    if (this.syntax.id === 'bash' && quote === '"') {
      const end = bashDelimiterEnd(this.source, start + 1, quote);
      if (end === undefined) {
        throw new SyntaxError('Unterminated Bash text literal', this.line);
      }
      return { raw: this.source.slice(start + 1, end - 1), end };
    }
    return readQuoted(this.source, start, quote, this.line, {
      doubled,
      triple,
      python: this.syntax.id === 'python',
      multiline:
        triple ||
        quote === '`' ||
        ['fortran', 'rocq', 'sql', 'vb'].includes(this.syntax.id),
    });
  }

  numericSyntax() {
    return this.syntax.preserveBorrows ? 'rust' : this.syntax.id;
  }

  basedWidth(body) {
    // In Rust, underscores may also precede a suffix or another underscore.
    return this.syntax.preserveBorrows
      ? /[iu](?:8|16|32|64|128|size)$/u.exec(body)?.[0]
      : this.syntax.id === 'rust'
        ? /(?:i64|usize)$/u.exec(body)?.[0]
        : undefined;
  }

  basedValue(prefix, digits) {
    const normalized = `0${prefix}${digits.replaceAll('_', '')}`;
    if (this.syntax.preserveBorrows) {
      try {
        const exact = BigInt(normalized);
        if (exact < 1n << 128n) {
          return String(exact);
        }
      } catch {
        // Report malformed digits with their source line below.
      }
    } else if (Number.isSafeInteger(Number(normalized))) {
      return String(Number(normalized));
    }
    throw new SyntaxError('Unsupported integer literal', this.line);
  }

  // Keep the original token span even when the decimal form is shorter.
  basedInteger() {
    const id = this.numericSyntax();
    if (!['javascript', 'typescript', 'go', 'python', 'rust'].includes(id)) {
      return false;
    }
    const match = /^0([bBoOxX])([\p{Alphabetic}\p{N}_]*)/u.exec(this.rest());
    if (!match) {
      return false;
    }
    const [spelling, prefix, body] = match;
    const rustSuffix = this.basedWidth(body);
    const digits = rustSuffix ? body.slice(0, -rustSuffix.length) : body;
    if (
      (id === 'rust' && /[BOX]/u.test(prefix)) ||
      (['javascript', 'typescript'].includes(id) && digits.startsWith('_')) ||
      (id !== 'rust' && (digits.endsWith('_') || digits.includes('__')))
    ) {
      throw new SyntaxError('Unsupported integer literal', this.line);
    }
    this.index += spelling.length;
    this.push('number', this.basedValue(prefix, digits), { rustSuffix });
    return true;
  }

  // Consume a group only if the next character is a digit. A trailing
  // underscore can belong to a width suffix (Crystal), and the C++ digit
  // separator is also the delimiter for character literals.
  decimal() {
    const source = this.rest();
    const id = this.numericSyntax();
    const grouping = decimalGrouping.get(id);
    if (grouping) {
      const match = grouping.exec(source)?.[0];
      if (match && /['_]/u.test(match)) {
        this.checkSeparatedDigits(match.replace(/['_]/gu, ''));
      }
      return match;
    }
    if (!['javascript', 'typescript', 'go', 'python', 'rust'].includes(id)) {
      const pattern =
        id === 'fortran'
          ? /^\d+(\.\d+)?([eEdD][+-]?\d+)?/
          : /^\d+(\.\d+)?([eE][+-]?\d+)?/;
      return pattern.exec(source)?.[0];
    }
    // Rust permits repeated separators and a separator before a width.
    if (id === 'rust') {
      const match =
        /^\d[\d_]*(?:\.(?:\d[\d_]*|(?![.\p{Alphabetic}_])))?(?:[eE][+-]?_*\d[\d_]*)?/u.exec(
          source
        )?.[0];
      if (match?.includes('_')) {
        this.checkSeparatedDigits(match.replaceAll('_', ''));
      }
      return match;
    }
    const match =
      /^(?:\d(?:_?\d)*(?:\.(?:\d(?:_?\d)*|(?=[eE][+-]?\d)|(?![.\p{Alphabetic}_])))?|\.\d(?:_?\d)*)(?:[eE][+-]?\d(?:_?\d)*)?/u.exec(
        source
      )?.[0];
    if (!match?.includes('_')) {
      return match;
    }
    this.checkSeparatedDigits(match.replaceAll('_', ''));
    return match;
  }

  checkSeparatedDigits(normalized) {
    if (this.syntax.preserveBorrows) {
      return;
    }
    const id = this.syntax.id;
    if (
      (!['rust', 'go'].includes(id) && /^0\d/u.test(normalized)) ||
      (id !== 'python' &&
        !(id === 'go' && /^0\d/u.test(normalized)) &&
        /^\d+$/u.test(normalized) &&
        !Number.isSafeInteger(Number(normalized)))
    ) {
      throw new SyntaxError('Unsupported separated integer literal', this.line);
    }
  }

  integerSuffix(number) {
    if (!/^\d+$/u.test(number)) {
      return;
    }
    if (this.syntax.id === 'blood') {
      return /^i64(?![\p{Alphabetic}\p{N}_])/u.exec(this.rest())?.[0];
    }
    if (this.syntax.id === 'crystal') {
      return /^_i64(?![\p{Alphabetic}\p{N}_])/u.exec(this.rest())?.[0];
    }
    if (['kotlin', 'd'].includes(this.syntax.id)) {
      return /^L(?![\p{Alphabetic}\p{N}_])/u.exec(this.rest())?.[0];
    }
    if (['java', 'csharp', 'groovy'].includes(this.syntax.id)) {
      return /^[Ll](?![\p{Alphabetic}\p{N}_])/u.exec(this.rest())?.[0];
    }
    if (['c', 'cpp', 'objc'].includes(this.syntax.id)) {
      return /^(?:LL|ll)(?![\p{Alphabetic}\p{N}_])/u.exec(this.rest())?.[0];
    }
  }

  // The hexadecimal real and integer spellings share a prefix.
  basedNumber() {
    if (this.source[this.index] !== '0') {
      return false;
    }
    if (this.syntax.id === 'go') {
      const real = goHexReal(this.rest(), this.line);
      if (real) {
        this.index += real.length;
        this.push('number', real.decimal);
        return true;
      }
    }
    return this.basedInteger();
  }

  // A type suffix alone makes an otherwise integral spelling real.
  suffixedReal(number) {
    if (
      !['rust', 'blood'].includes(this.numericSyntax()) ||
      number.endsWith('.')
    ) {
      return false;
    }
    const [suffix, width] =
      /^_*(f32|f64)(?![\p{Alphabetic}\p{N}_])/u.exec(this.rest()) ?? [];
    if (
      !suffix ||
      (this.syntax.id === 'blood' && suffix !== 'f64') ||
      (width === 'f32' && !this.syntax.preserveBorrows)
    ) {
      return false;
    }
    this.index += suffix.length;
    this.push('number', /[.eE]/.test(number) ? number : `${number}.0`, {
      rustSuffix: this.syntax.preserveBorrows ? width : undefined,
    });
    return true;
  }

  integerWidth(number) {
    if (!/^\d+$/u.test(number)) {
      return undefined;
    }
    if (this.syntax.preserveBorrows) {
      return /^[iu](?:8|16|32|64|128|size)(?![\p{Alphabetic}\p{N}_])/u.exec(
        this.rest()
      )?.[0];
    }
    return this.syntax.id === 'rust'
      ? /^(?:i64|usize)(?![\p{Alphabetic}\p{N}_])/u.exec(this.rest())?.[0]
      : undefined;
  }

  number() {
    if (this.basedNumber()) {
      return true;
    }
    const spelling = this.decimal();
    if (!spelling) {
      return false;
    }
    this.index += spelling.length;
    let number = spelling.replace(/['_]/gu, '').replace(/d/i, 'e');
    // Go's leading zero selects octal only for integers. A decimal
    // fraction or exponent still denotes a base-ten floating literal.
    if (this.syntax.id === 'go' && /^0\d+$/u.test(number)) {
      const value = Number(`0o${number}`);
      if (!Number.isSafeInteger(value)) {
        throw new SyntaxError('Unsupported Go octal integer', this.line);
      }
      number = String(value);
    }
    if (this.suffixedReal(number)) {
      return true;
    }
    const rustSuffix = this.integerWidth(number);
    this.push('number', number, { rustSuffix });
    // R writes integers as 1L and Scala long ones.
    const suffix =
      rustSuffix ??
      this.integerSuffix(number) ??
      this.syntax.numberSuffix ??
      this.syntax.longSuffix;
    if (suffix && this.source.startsWith(suffix, this.index)) {
      this.index += suffix.length;
    }
    return true;
  }

  // Names, including Rust macro names such as println! (but not "x != y").
  // Where "!" starts a comment (Fortran), it never ends a name. Letters of
  // every script make names ("сумма"); the span says where the name stands,
  // so identifiers can be renamed in place.
  name() {
    const pattern =
      this.syntax.id === 'java'
        ? /^[\p{Alphabetic}_$][\p{Alphabetic}\p{N}_$]*/u
        : this.syntax.lineComment === '!'
          ? /^[\p{Alphabetic}_][\p{Alphabetic}\p{N}_]*/u
          : /^[\p{Alphabetic}_][\p{Alphabetic}\p{N}_]*!?/u;
    const name = pattern.exec(this.rest());
    if (!name) {
      return false;
    }
    const value =
      name[0].endsWith('!') && this.source[this.index + name[0].length] === '='
        ? name[0].slice(0, -1)
        : name[0];
    if (this.syntax.id === 'rattle' && this.syntax.preserveBorrows) {
      const clause = closureClause(value, this.tokens, this.rest());
      if (clause) {
        this.push('rattleClause', clause);
        this.index += clause.length;
        this.line += clause.split('\n').length - 1;
        return true;
      }
    }
    this.push(
      'name',
      this.syntax.id === 'sql' ? asciiLowercase(value) : value,
      {
        span: [this.index, this.index + value.length],
      }
    );
    this.index += value.length;
    return true;
  }

  // Keep the sigil in rawSpan but outside the identifier's rename span.
  sigil() {
    if (
      this.syntax.variableSigil !== this.source[this.index] ||
      !/[\p{Alphabetic}_]/u.test(this.source[this.index + 1] ?? '')
    ) {
      return false;
    }
    this.index += 1;
    return this.name();
  }

  symbol() {
    // Consecutive stars in a native Rattle expression each dereference one pointer.
    const symbol = this.symbols.find(
      (candidate) =>
        !(this.syntax.preserveBorrows && candidate === '**') &&
        this.source.startsWith(candidate, this.index)
    );
    if (!symbol) {
      const character = String.fromCodePoint(
        this.source.codePointAt(this.index)
      );
      throw withOrigin(
        new SyntaxError(`Unexpected character "${character}"`, this.line),
        sourceLocator(this.source)(this.index, this.index + character.length)
      );
    }
    this.trackDepth(symbol);
    this.push('symbol', symbol);
    this.index += symbol.length;
    return true;
  }

  startsClosureBody(symbol) {
    return (
      symbol === '=' &&
      this.depth > 0 &&
      ['}', '.', 'closure', '.', '{'].every(
        (value, i) => this.tokens.at(-1 - i)?.value === value
      )
    );
  }

  // Keep the newlines in R blocks and Nim closure bodies even when
  // the block is inside a call. Restore the surrounding depth on exit.
  trackDepth(symbol) {
    const nim = this.syntax.id === 'nim';
    if (nim && this.startsClosureBody(symbol)) {
      this.blockDepths.push(this.depth - 1);
      this.depth = 0;
    } else if (nim && symbol === ')' && this.depth === 0) {
      this.depth = this.blockDepths.pop() ?? 0;
    } else if (this.syntax.id === 'r' && symbol === '{') {
      this.blockDepths.push(this.depth);
      this.depth = 0;
    } else if (this.syntax.id === 'r' && symbol === '}') {
      this.depth = this.blockDepths.pop() ?? 0;
    } else if (['(', '['].includes(symbol)) {
      this.depth += 1;
    } else if ([')', ']'].includes(symbol) && this.depth > 0) {
      this.depth -= 1;
    }
  }
}

// Which interpolation style a text literal uses, from the language's
// interpolation table: each entry names a quote, an optional prefix such as
// Python's f, and the style. Literals that match no entry are plain text.
function interpolationStyle(syntax, quote, prefix) {
  const entry = (syntax.interpolation ?? []).find(
    (candidate) =>
      candidate.prefix === prefix &&
      (candidate.quote === undefined || candidate.quote === quote)
  );
  return entry?.style ?? 'plain';
}
