import { node, number } from '../../meta/tree.js';
import { SyntaxError } from '../lexer.js';
import { atCommandEnd, bashNumber } from './bash-output.js';

// The variable a function leaves its value in, and the variables that keep
// a value while the next call runs.
export const reply = 'REPLY';
export const byteReply = 'REPLY_BYTES';
export const arrayBinding = (name) => (name === byteReply ? reply : name);

function numericWord(word) {
  const value = Number(word);
  if (Number.isSafeInteger(value) && String(value) === word) {
    return number(value);
  }
  const real = { ...number(value), type: 'real' };
  return Number.isFinite(value) &&
    /[.eE]/u.test(word) &&
    bashNumber(real) === word
    ? real
    : undefined;
}

// In a quoted word, only literal spaces delimit vector elements.
// Spaces in an arithmetic expansion or array index belong to the expression.
function vectorElements(value) {
  const parts = value.kind === 'Interpolation' ? value.parts : [value];
  const elements = [];
  let current;
  for (const part of parts) {
    if (part.kind !== 'Text') {
      if (current) {
        return undefined;
      }
      current = part;
      continue;
    }
    const words = part.value.split(' ');
    for (const [index, word] of words.entries()) {
      if (index) {
        if (!current) {
          return undefined;
        }
        elements.push(current);
        current = undefined;
      }
      if (word) {
        if (current) {
          return undefined;
        }
        current = numericWord(word);
        if (!current) {
          return undefined;
        }
      }
    }
  }
  return current && [...elements, current];
}

// Numeric vectors travel as one space-separated word. Only a positional
// array binding may unpack that word, so ordinary text stays text.
function numericVector(parser) {
  const token = parser.next();
  if (token.type === 'text' && token.quote === '"') {
    const match = /^\$\{([a-zA-Z_]\w*)\[\*\]\}$/u.exec(token.value);
    if (match) {
      return node('Name', { name: arrayBinding(match[1]) });
    }
    const elements = vectorElements(parser.quoted(token));
    if (elements) {
      return node('ArrayLiteral', { elements });
    }
  }
  if (token.type === 'text' && token.quote === "'") {
    const words = token.value === '' ? [] : token.value.split(' ');
    const elements = words.map(numericWord);
    if (elements.every(Boolean)) {
      return node('ArrayLiteral', { elements });
    }
  }
  throw new SyntaxError('Expected a packed Bash numeric array', token.line);
}

// A count followed by separate words preserves empty and multiword entries.
// Read the count only at a declared text vector position.
function textVector(parser) {
  const token = parser.next();
  if (token.type === 'text' && token.quote === '"') {
    const match = /^\$\{#([a-zA-Z_]\w*)\[@\]\}$/u.exec(token.value);
    const next = parser.peek();
    if (match && next.quote === '"' && next.value === `\${${match[1]}[@]}`) {
      parser.next();
      return node('Name', { name: match[1] });
    }
  }
  if (token.type !== 'number' || !/^(?:0|[1-9]\d*)$/u.test(token.value)) {
    throw new SyntaxError('Expected a Bash text array count', token.line);
  }
  const elements = [];
  while (elements.length < Number(token.value)) {
    if (atCommandEnd(parser) || parser.is(')')) {
      throw new SyntaxError('Missing Bash text array element', token.line);
    }
    elements.push(parser.word());
  }
  return node('ArrayLiteral', { elements });
}

export function readTextParameter(
  parser,
  expected,
  parameter,
  names,
  texts,
  parameters
) {
  if (
    parser.peek().quote === '"' &&
    parser.peek().value === `\${@:${expected + 1}:$${expected}}`
  ) {
    if (names.has(parameter) || expected > 9) {
      throw new SyntaxError(
        'Invalid Bash text array parameter',
        parser.peek().line
      );
    }
    names.add(parameter);
    texts.add(parameters.length);
    parameters.push({ name: parameter, type: 'array<text>' });
    parser.next();
    parser.expect(')');
    parser.expect(';');
    parser.expect('builtin');
    parser.expect('shift');
    const count = parser.next();
    if (
      count.quote !== '"' ||
      count.value !== `$(($${expected}+${expected}))`
    ) {
      throw new SyntaxError('Expected shift past Bash text array', count.line);
    }
    return true;
  }
  return false;
}

export function commandArgument(parser, callee, index) {
  if (parser.textVectors?.get(callee)?.has(index)) {
    return textVector(parser);
  }
  return parser.vectorPositions?.get(callee)?.has(index)
    ? numericVector(parser)
    : parser.word();
}

export function positionalLocal(parser) {
  if (!parser.is('local')) {
    return false;
  }
  const start = parser.is('(', 3) ? 4 : 3;
  return (
    (parser.is('$', start) && parser.peek(start + 1).type === 'number') ||
    (start === 4 &&
      parser.peek(start).quote === '"' &&
      parser.peek(start).value.startsWith('${@:'))
  );
}

export function bracedValue(parser) {
  // ${#a[@]}: the length of the array a.
  if (parser.accept('#')) {
    const array = node('Name', { name: parser.expectName() });
    for (const symbol of ['[', '@', ']', '}']) {
      parser.expect(symbol);
    }
    return node('Length', { array });
  }
  const name = node('Name', { name: parser.expectName() });
  if (parser.accept('[')) {
    const index = parser.expression();
    parser.expect(']');
    parser.expect('}');
    return node('Index', { array: name, index });
  }
  parser.expect('}');
  return name;
}
