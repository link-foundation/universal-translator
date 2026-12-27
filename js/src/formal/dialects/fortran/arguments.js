// A procedure can write through an array parameter. Give each integer
// constructor its own definable actual argument, including zero-size arrays.
import { name, node, rewrite, walk } from '../../../meta/tree.js';
import { SyntaxError } from '../../lexer.js';

const literal = (a) =>
  a.kind === 'ArrayLiteral' &&
  (!a.type || a.type === 'array') &&
  a.elements.every((x) => x.kind === 'Number' && x.type !== 'real');

export function arrayArguments(emitter, statement) {
  if (
    !['Print', 'Assignment', 'Declaration', 'Evaluate', 'Return'].includes(
      statement.kind
    )
  ) {
    return false;
  }
  const taken = new Set();
  let needed = false;
  walk(statement, (n) => {
    if (n.kind === 'Call' && n.arguments.some(literal)) {
      needed = true;
    }
    for (const key of [n.name, n.callee]) {
      if (key) {
        taken.add(key.toLowerCase());
      }
    }
  });
  if (!needed) {
    return false;
  }
  const arrays = new Map();
  let counter = 0;
  function materialize(a) {
    if (!literal(a)) {
      return a;
    }
    let id;
    do {
      id = `ut_actual${++counter}`;
    } while (taken.has(id));
    arrays.set(id, a.elements);
    return name(id);
  }
  const body = rewrite(statement, (n) =>
    n.kind === 'Call' ? { ...n, arguments: n.arguments.map(materialize) } : n
  );
  emitter.line('block');
  emitter.depth++;
  for (const [id, items] of arrays) {
    emitter.line(`integer(8) :: ${id}(${items.length})`);
  }
  for (const [id, items] of arrays) {
    if (items.length) {
      emitter.line(
        `${id} = [${items.map((v) => emitter.argument(v)).join(', ')}]`
      );
    }
  }
  emitter.statement(body);
  emitter.depth--;
  emitter.line('end block');
  return true;
}

// Only fold a fresh local used once with its exact literal initializer.
// Inlining a shared object or an expression with effects changes meaning.
export function readArrayBlock(parser) {
  const arrays = new Map();
  parser.expect('block');
  parser.skipLines();
  const fail = () => {
    throw new SyntaxError(
      'Expected single-use Fortran array argument',
      parser.peek().line
    );
  };
  while (parser.accept('integer')) {
    parser.expect('(');
    if (parser.peek().type !== 'number' || Number(parser.next().value) !== 8) {
      fail();
    }
    parser.expect(')');
    parser.expect('::');
    const id = parser.expectName();
    if (!/^ut_actual[0-9]+$/u.test(id) || arrays.has(id)) {
      fail();
    }
    parser.expect('(');
    const length = parser.next().value;
    if (!/^\d+$/u.test(length)) {
      fail();
    }
    parser.expect(')');
    arrays.set(id, Number(length));
    parser.skipLines();
  }
  if (!arrays.size) {
    fail();
  }
  for (const [id, count] of arrays) {
    if (!count) {
      arrays.set(id, node('ArrayLiteral', { elements: [] }));
      continue;
    }
    parser.expect(id);
    parser.expect('=');
    const a = parser.expression();
    if (!literal(a) || a.elements.length !== count) {
      fail();
    }
    arrays.set(id, a);
    parser.skipLines();
  }
  const body = parser.actionStatement();
  parser.skipLines();
  parser.expect('end');
  parser.expect('block');
  const used = new Set();
  const result = rewrite(body, (n) => {
    if (n.kind !== 'Name' || !arrays.has(n.name)) {
      return n;
    }
    if (used.has(n.name)) {
      fail();
    }
    used.add(n.name);
    return arrays.get(n.name);
  });
  if (used.size !== arrays.size) {
    fail();
  }
  return result;
}
