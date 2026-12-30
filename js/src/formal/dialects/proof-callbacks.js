// Lean and Rocq group callback signatures and apply functions by juxtaposition.
import { functionType } from '../../meta/callables.js';
import { node } from '../../meta/tree.js';

function signature(words, arrow, scalar) {
  if (words[0] !== '(' || words.at(-1) !== ')') {
    return scalar(words.join(' '));
  }
  const parts = [];
  let depth = 0;
  let start = 1;
  for (let i = 1; i < words.length - 1; i += 1) {
    if (words[i] === arrow && !depth) {
      parts.push(signature(words.slice(start, i), arrow, scalar));
      start = i + 1;
    }
    depth += Number(words[i] === '(') - Number(words[i] === ')');
  }
  const result = signature(words.slice(start, -1), arrow, scalar);
  if (!parts.length) {
    return result;
  }
  return functionType(
    parts.length === 1 && parts[0] === 'nothing' ? [] : parts,
    result
  );
}

export function proofType(parser, stop, arrow, scalar) {
  const words = [];
  let depth = 0;
  while ((depth || !parser.is(stop)) && parser.peek().type !== 'end') {
    const word = parser.next().value;
    depth += Number(word === '(') - Number(word === ')');
    words.push(word);
  }
  return signature(words, arrow, scalar);
}

export function proofLambda(parser) {
  const parameters = [];
  const parameterTypes = [];
  if (!parser.is('(')) {
    parameters.push(parser.expectName());
  }
  while (parser.accept('(')) {
    const name = parser.expectName();
    parser.expect(':');
    const type = parser.typeUntil(')');
    parser.expect(')');
    if (name !== '_' || type !== 'nothing') {
      parameters.push(name);
      parameterTypes.push(type);
    }
  }
  parser.expect('=>');
  return node('Lambda', {
    parameters,
    parameterTypes,
    body: parser.expression(),
  });
}
