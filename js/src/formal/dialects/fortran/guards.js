// Fortran permits an eager read of the right operand even when the
// left-hand side decides the result. Guard both subscripts and calls.
import { name, node, walk } from '../../../meta/tree.js';
import { SyntaxError } from '../../lexer.js';

const logical = (value) =>
  value.kind === 'Binary' && ['and', 'or'].includes(value.operator);
function evaluate(emitter, value, flag) {
  if (!logical(value)) {
    emitter.line(`${flag} = ${emitter.expression(value)}`);
    return;
  }
  evaluate(emitter, value.left, flag);
  const test = value.operator === 'and' ? '.true.' : '.false.';
  emitter.line(`if (${flag} .eqv. ${test}) then`);
  emitter.depth++;
  evaluate(emitter, value.right, flag);
  emitter.depth--;
  emitter.line('end if');
}

function guardedOperand(statement) {
  const stored = ['Assignment', 'Declaration', 'Return'].includes(
    statement.kind
  );
  if (!stored && !['If', 'While'].includes(statement.kind)) {
    return undefined;
  }
  const condition = stored ? statement.value : statement.condition;
  if (!condition || !logical(condition)) {
    return undefined;
  }
  let needed = false;
  walk(condition, (n) => {
    needed ||= n.kind === 'Index' || n.kind === 'Call';
  });
  return needed ? condition : undefined;
}

export function guardedAccess(emitter, statement) {
  const condition = guardedOperand(statement);
  if (!condition) {
    return false;
  }
  const taken = new Set();
  walk(statement, (n) => {
    for (const id of [n.name, n.callee, n.variable]) {
      if (id) {
        taken.add(id.toLowerCase());
      }
    }
  });
  let flag = 'ut_guard';
  while (taken.has(flag)) {
    flag += '_';
  }
  emitter.line('block');
  emitter.depth++;
  emitter.line(`logical :: ${flag}`);
  const loop = statement.kind === 'While';
  if (loop) {
    emitter.line('do');
    emitter.depth++;
  }
  evaluate(emitter, condition, flag);
  if (loop) {
    emitter.line(`if (.not. ${flag}) exit`);
    emitter.body(statement.body);
    emitter.depth--;
    emitter.line('end do');
  } else if (statement.kind === 'If') {
    emitter.ifStatement({ ...statement, condition: name(flag) });
  } else {
    emitter.statement({ ...statement, value: name(flag) });
  }
  emitter.depth--;
  emitter.line('end block');
  return true;
}

function readTree(p, flag) {
  p.expect(flag);
  p.expect('=');
  let left = p.expression();
  p.skipLines();
  while (p.is('if') && p.is('.eqv.', 3)) {
    p.expect('if');
    p.expect('(');
    p.expect(flag);
    p.expect('.eqv.');
    const and = p.accept('.true.');
    if (!and) {
      p.expect('.false.');
    }
    p.expect(')');
    p.expect('then');
    p.skipLines();
    const right = readTree(p, flag);
    p.expect('end');
    p.expect('if');
    p.skipLines();
    left = node('Binary', { operator: and ? 'and' : 'or', left, right });
  }
  return left;
}

export function readGuard(p) {
  p.expect('block');
  p.skipLines();
  p.expect('logical');
  p.expect('::');
  const flag = p.expectName();
  p.skipLines();
  const loop = p.accept('do');
  p.skipLines();
  const condition = readTree(p, flag);
  let statement;
  if (loop) {
    for (const t of ['if', '(', '.not.', flag, ')', 'exit']) {
      p.expect(t);
    }
    statement = node('While', { condition, body: p.until('do') });
  } else if (p.is('=', 1)) {
    const target = p.actionStatement();
    if (target.value?.kind !== 'Name' || target.value.name !== flag) {
      throw new SyntaxError('Expected Fortran guard value', p.peek().line);
    }
    statement = { ...target, value: condition };
  } else {
    p.expect('if');
    const branch = p.fortranIf(true);
    if (branch.condition.kind !== 'Name' || branch.condition.name !== flag) {
      throw new SyntaxError('Expected Fortran guard', p.peek().line);
    }
    statement = { ...branch, condition };
  }
  p.skipLines();
  p.expect('end');
  p.expect('block');
  walk(statement, (n) => {
    if (
      [n.name, n.variable, n.callee].some(
        (id) => id?.toLowerCase() === flag.toLowerCase()
      )
    ) {
      throw new SyntaxError('Reused Fortran guard', p.peek().line);
    }
  });
  return statement;
}
