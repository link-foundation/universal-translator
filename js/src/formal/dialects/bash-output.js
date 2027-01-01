import { runtimeOperation } from '../../meta/runtime-operations.js';
import { node, text } from '../../meta/tree.js';
import { SyntaxError } from '../lexer.js';
import { realText } from '../numbers.js';

export function atCommandEnd(parser) {
  return (
    parser.is(';') || ['newline', 'end', 'comment'].includes(parser.peek().type)
  );
}

export function adjacent(left, right) {
  return Boolean(
    left.rawSpan && right.rawSpan && left.rawSpan[1] === right.rawSpan[0]
  );
}

// A bare expression must never become a shell command. The colon builtin
// expands its arguments without printing them. A separate -- word preserves
// the array boundary, even for a single element or the empty array.
export function readEvaluation(parser) {
  if (!parser.is('builtin') || !parser.is(':', 1)) {
    return undefined;
  }
  parser.position += 2;
  const sequence = parser.peek().type === 'symbol' && parser.accept('--');
  const elements = [];
  while (!atCommandEnd(parser)) {
    if (parser.is('(')) {
      throw new SyntaxError('Expected a Bash word', parser.peek().line);
    }
    elements.push(parser.word());
  }
  if (
    parser.hasBuiltinOverride('builtin') ||
    (!sequence && elements.length !== 1)
  ) {
    throw new SyntaxError('Expected one Bash expression', parser.peek().line);
  }
  return node('Evaluate', {
    expression: sequence ? node('ArrayLiteral', { elements }) : elements[0],
  });
}

export function evaluation(emitter, expression) {
  if (expression.kind === 'ArrayLiteral') {
    const values = expression.elements.map((item) => emitter.lift(item));
    return ['builtin : --', ...values.map((item) => emitter.word(item))].join(
      ' '
    );
  }
  return `builtin : ${emitter.word(emitter.lift(expression))}`;
}

function echoFormat(parser) {
  if (
    parser.is('-') &&
    parser.is('n', 1) &&
    adjacent(parser.peek(), parser.peek(1))
  ) {
    parser.position += 2;
    return '%s';
  }
  return '';
}

function stderrRedirect(parser) {
  return (
    parser.is('>') &&
    parser.is('&', 1) &&
    adjacent(parser.peek(), parser.peek(1)) &&
    parser.peek(2).type === 'number' &&
    parser.peek(2).value === '2'
  );
}

function literalOutputWord(parser) {
  const first = parser.peek();
  const ansi = parser.is('$') && adjacent(first, parser.peek(1));
  const literal = ansi ? parser.peek(1) : first;
  return (
    literal.type === 'text' &&
    literal.quote === "'" &&
    (!ansi || !literal.value.replace(/\\[ntr\\']/g, '').includes('\\'))
  );
}

function printfFormat(parser) {
  const format = parser.next();
  if (
    format.type !== 'text' ||
    !['%s', '%s\\n', '%.0f', '%.0f\\n', '\\n'].includes(format.value)
  ) {
    throw new SyntaxError(
      `Unsupported printf format "${format.value}"`,
      format.line
    );
  }
  return format.value;
}

function readRedirectedOutput(parser, value, newline, literal, qualified) {
  parser.position += 3;
  if (
    !literal ||
    value.kind !== 'Text' ||
    value.value.includes('\0') ||
    !atCommandEnd(parser) ||
    parser.hasBuiltinOverride(qualified ? 'builtin' : 'printf')
  ) {
    throw new SyntaxError(
      'Bash standard error requires literal builtin printf',
      parser.peek().line
    );
  }
  return node('PrintError', { value, newline });
}

// Other uses of %.0f can round a fraction or repeat the conversion.
// Read only the exact whole-real form emitted by the Bash writer.
function wholeRealOutput(parser, newline) {
  const negative = parser.is('-') && adjacent(parser.peek(), parser.peek(1));
  const token = parser.peek(Number(negative));
  const value = Number(token.value);
  if (
    token.type !== 'number' ||
    !Number.isSafeInteger(value) ||
    token.value !== realText(value)
  ) {
    throw new SyntaxError('Expected a whole real literal', token.line);
  }
  const literal = parser.word();
  if (!atCommandEnd(parser)) {
    throw new SyntaxError('Expected one whole real literal', token.line);
  }
  return node('Print', { value: literal, newline });
}

// echo word, or printf with a single conversion or line break.
export function readOutput(parser) {
  if (parser.is('builtin') && parser.is('printf', 1)) {
    parser.next();
    return readOutputCommand(parser, true);
  }
  return parser.is('echo') || parser.is('printf')
    ? readOutputCommand(parser, false)
    : undefined;
}

function readOutputCommand(parser, qualified) {
  const printf = parser.next().value === 'printf';
  const format = printf ? printfFormat(parser) : echoFormat(parser);
  const ends = atCommandEnd(parser) || (printf && stderrRedirect(parser));
  if (format === '\\n' && !ends) {
    throw new SyntaxError(
      'Unexpected argument to a newline-only printf',
      parser.peek().line
    );
  }
  const newline = !format || format.endsWith('\\n');
  if (format.startsWith('%.0f')) {
    return wholeRealOutput(parser, newline);
  }
  const literal = ends || literalOutputWord(parser);
  const value = ends ? text('') : parser.word();
  return printf && stderrRedirect(parser)
    ? readRedirectedOutput(parser, value, newline, literal, qualified)
    : node('Print', { value, newline });
}

export const numericArray = (type) =>
  type === 'array' || type === 'array<real>';

export function commandWord(emitter, value, nested) {
  if (value.type === 'array<text>') {
    if (value.kind === 'Name') {
      return `"\${#${value.name}[@]}" "\${${value.name}[@]}"`;
    }
    if (value.kind === 'ArrayLiteral') {
      return [
        value.elements.length,
        ...value.elements.map((item) => emitter.word(item)),
      ].join(' ');
    }
  }
  if (value.kind === 'Name' && numericArray(value.type)) {
    return `"\${${value.name}[*]}"`;
  }
  if (
    value.kind === 'ArrayLiteral' &&
    value.elements.every(
      (item) =>
        item.kind === 'Number' &&
        (Number.isSafeInteger(item.value) ||
          (value.type === 'array<real>' && Number.isFinite(item.value)))
    )
  ) {
    return `'${value.elements.map(bashNumber).join(' ')}'`;
  }
  if (value.kind === 'ArrayLiteral' && numericArray(value.type)) {
    return `"${value.elements.map((part) => emitter.word(part, true)).join(' ')}"`;
  }
  return emitter.word(value, nested);
}

export function variableWord(value, nested) {
  if (nested && numericArray(value.type)) {
    return `("\${${value.name}[@]}")`;
  }
  return nested ? `$${value.name}` : `"$${value.name}"`;
}

// Words: how a value is written as an argument, inside text, and inside
// arithmetic.
export function negativeNumber(digits) {
  const result = node('Number', { value: -Number(digits) });
  if (/[.eE]/u.test(digits)) {
    result.type = 'real';
  }
  return result;
}

export const wholeReal = (value) =>
  value.kind === 'Number' &&
  value.type === 'real' &&
  Number.isSafeInteger(value.value);

export function bashNumber(value) {
  return value.type === 'real' ? realText(value.value) : String(value.value);
}

const lengthForLocale = new Map([
  ['C', 'TextUtf8Length'],
  ['C.UTF-8', 'TextLength'],
]);

// The locale change and output are contained in the command substitution.
function readScopedLength(parser) {
  const locale = parser.peek(2);
  const format = parser.peek(6);
  const expansion = parser.peek(7);
  const measure = locale.type === 'text' && lengthForLocale.get(locale.value);
  if (
    !measure ||
    !parser.is('LC_ALL') ||
    !parser.is('=', 1) ||
    !parser.is(';', 3) ||
    !parser.is('builtin', 4) ||
    !parser.is('printf', 5) ||
    format.type !== 'text' ||
    format.value !== '%s' ||
    expansion.quote !== '"' ||
    !parser.is(')', 8)
  ) {
    return undefined;
  }
  const match = /^\$\{#([A-Za-z_][A-Za-z0-9_]*)\}$/u.exec(expansion.value);
  if (!match || !parser.scalarParameters?.has(match[1])) {
    return undefined;
  }
  parser.position += 9;
  return runtimeOperation(measure, [node('Name', { name: match[1] })]);
}

export function readCommandSubstitution(parser, reply) {
  const measure = readScopedLength(parser);
  if (measure) {
    return measure;
  }
  const call = parser.command();
  let output;
  if (parser.accept(';')) {
    parser.expect('echo');
    output = parser.word();
  }
  if (
    parser.randomDrawBindings?.has(call.callee) &&
    (output?.kind !== 'Name' || output.name !== reply)
  ) {
    throw new SyntaxError(
      'Bash bounded draws must return REPLY from command substitution',
      parser.peek().line
    );
  }
  parser.expect(')');
  return call;
}
