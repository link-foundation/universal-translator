import { runtimeOperation } from '../../meta/runtime-operations.js';
import { node, text } from '../../meta/tree.js';
import { SyntaxError } from '../lexer.js';

// A single expansion such as "$count" reads back as the binding itself.
// Text arguments need the decimal spelling of an integer binding.
const textInputs = new Set([
  'TextCompare',
  'TextLength',
  'TextUtf8Length',
  'TextUtf16Length',
  'TextItem',
  'TextSlice',
  'TextCharacters',
]);

export function bashTextArguments(current) {
  if (!textInputs.has(current.kind)) {
    return current;
  }
  const count = current.kind === 'TextCompare' ? 2 : 1;
  const args = current.arguments.map((part, index) =>
    index < count && part.type === 'integer'
      ? node('Interpolation', { parts: [part], type: 'text' })
      : part
  );
  return { ...current, arguments: args };
}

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
    !['%s', '%s\\n', '\\n'].includes(format.value)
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

// echo word, or printf with a single string conversion or line break.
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
  const literal = ends || literalOutputWord(parser);
  const value = ends ? text('') : parser.word();
  return printf && stderrRedirect(parser)
    ? readRedirectedOutput(parser, value, newline, literal, qualified)
    : node('Print', { value, newline });
}

export const numericArray = (type) =>
  type === 'array' || type === 'array<real>';

export function commandWord(emitter, value, nested) {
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
export function bashNumber(value) {
  return value.type === 'real' && Number.isSafeInteger(value.value)
    ? `${value.value}.0`
    : String(value.value);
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
