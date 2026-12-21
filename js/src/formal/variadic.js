// Pack a single read-only rest parameter at direct calls. A spread
// already supplies a sequence, so it must not gain a second dimension.
import { validateDirectCalls } from './function-results.js';
import { SyntaxError } from './lexer.js';
import { numberType, node, walk } from '../meta/tree.js';

function reject(parser) {
  throw new SyntaxError(
    'Unsupported variadic binding or escape',
    parser.peek().line
  );
}

export function restParameter(parser, id) {
  const language = parser.syntax.id;
  const go = language === 'go';
  if (
    !['javascript', 'python', 'go'].includes(language) ||
    !parser.is('(') ||
    !parser.is(language === 'python' ? '*' : '...', go ? 2 : 1)
  ) {
    return undefined;
  }
  parser.next();
  if (!go) {
    parser.next();
  }
  const name = parser.expectName();
  if (go) {
    parser.expect('...');
    parser.expect('int');
  }
  parser.expect(')');
  const signatures = (parser.restSignatures ??= new Map());
  if (name === id || signatures.has(id)) {
    reject(parser);
  }
  signatures.set(id, { uses: 1, element: go ? 'integer' : undefined });
  return [{ name, type: go ? 'array' : undefined }];
}

export function restArguments(parser, expression) {
  const id = expression.name;
  const spec = expression.kind === 'Name' && parser.restSignatures?.get(id);
  if (!spec) {
    return undefined;
  }
  spec.uses++;
  const language = parser.syntax.id;
  const go = language === 'go';
  if (parser.is(language === 'python' ? '*' : '...', go ? 2 : 1)) {
    parser.next();
    if (!go) {
      parser.next();
    }
    const source = parser.expectName();
    if (go) {
      parser.expect('...');
    }
    parser.expect(')');
    return [node('Name', { name: source })];
  }
  return [node('ArrayLiteral', { elements: checkedElements(parser, spec) })];
}

function checkedElements(parser, spec) {
  const elements = parser.callArguments();
  for (const element of elements) {
    if (
      [
        'ArrayLiteral',
        'NamedArgument',
        'Lambda',
        'BlockLambda',
        'Boolean',
      ].includes(element.kind) ||
      (element.kind === 'Name' &&
        ['True', 'False', 'true', 'false', 'None', 'null'].includes(
          element.name
        ))
    ) {
      reject(parser);
    }
    const type =
      element.kind === 'Number'
        ? numberType(element)
        : element.kind === 'Text'
          ? 'text'
          : undefined;
    if (type) {
      spec.element ??= type;
      if (spec.element !== type) {
        reject(parser);
      }
    }
  }
  return elements;
}

// An indexed read or length accounts for one occurrence. Rebinding,
// mutation or passing the rest object elsewhere would expose aliasing.
export function checkRestBody(parser, rest, start, body) {
  if (!rest) {
    return;
  }
  const [{ name }] = rest;
  let reads = 0;
  walk(body, (item) => {
    if (
      (item.kind === 'Index' &&
        item.array.kind === 'Name' &&
        item.array.name === name) ||
      (parser.syntax.id === 'javascript' &&
        item.kind === 'Name' &&
        item.name === `${name}.length`) ||
      (parser.syntax.id !== 'javascript' &&
        item.kind === 'Call' &&
        item.callee === 'len' &&
        item.arguments.length === 1 &&
        item.arguments[0].kind === 'Name' &&
        item.arguments[0].name === name)
    ) {
      reads++;
    }
  });
  for (let i = start; i < parser.position; i++) {
    const token = parser.tokens[i];
    if (token.type === 'name' && token.value === name) {
      reads--;
    }
    if (
      token.type === 'text' &&
      token.style &&
      token.style !== 'plain' &&
      token.value.includes(name)
    ) {
      reject(parser);
    }
  }
  if (reads !== 0) {
    reject(parser);
  }
}

export function validateRestCalls(parser) {
  const counts = new Map();
  for (const [id, spec] of parser.restSignatures ?? []) {
    counts.set(id, spec.uses);
  }
  validateDirectCalls(parser, counts, reject);
}
