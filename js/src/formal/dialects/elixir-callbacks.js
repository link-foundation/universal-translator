// A local capture names a specific arity. Resolve forward references against
// the module's simple def headers before discarding the arity in the tree.
import { node } from '../../meta/tree.js';
import { SyntaxError } from '../lexer.js';

function captures(tokens, name, arity) {
  return tokens.some((token, i) => {
    if (
      token.type !== 'name' ||
      token.value !== 'def' ||
      tokens[i + 1]?.value !== name ||
      tokens[i + 2]?.value !== '('
    ) {
      return false;
    }
    let j = i + 3;
    for (let n = 0; n < arity; n++) {
      if (n && tokens[j++]?.value !== ',') {
        return false;
      }
      if (tokens[j++]?.type !== 'name') {
        return false;
      }
    }
    return tokens[j]?.value === ')';
  });
}
export function elixirCallback(parser) {
  if (parser.accept('&')) {
    const name = parser.expectName();
    parser.expect('/');
    const arity = parser.next();
    if (
      arity.type !== 'number' ||
      !/^\d+$/u.test(arity.value) ||
      !captures(parser.tokens, name, Number(arity.value))
    ) {
      throw new SyntaxError(
        `Unknown Elixir capture ${name}/${arity.value}`,
        arity.line
      );
    }
    return node('FunctionReference', { name });
  }
  if (parser.accept('fn')) {
    const parameters = [];
    if (!parser.is('->')) {
      do {
        const parameter = parser.expectName();
        if (parameters.includes(parameter)) {
          throw new SyntaxError(
            'Repeated Elixir parameter',
            parser.peek().line
          );
        }
        parameters.push(parameter);
      } while (parser.accept(','));
    }
    parser.expect('->');
    const body = parser.expression();
    parser.expect('end');
    return node('Lambda', { parameters, body });
  }
  return undefined;
}
export function elixirInvocation(parser, target) {
  while (parser.is('.') && parser.is('(', 1)) {
    parser.next();
    target = node('Invoke', { target, arguments: parser.callArguments() });
  }
  return target;
}
