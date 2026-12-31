import { node, walk } from '../../meta/tree.js';
import { SyntaxError } from '../lexer.js';

// Each group executes in this shell, preserving trailing newlines in REPLY.
// Fold the commands back into the test exactly as for an ordinary statement.
export function readGroup(p, joinReplies) {
  p.expect('{');
  p.skipLines();
  const left = p.is('{') ? readGroup(p, joinReplies) : undefined;
  let condition;
  if (left && p.is('{', 1)) {
    const and = p.accept('&&');
    if (!and) {
      p.expect('||');
    }
    condition = node('Binary', {
      operator: and ? 'and' : 'or',
      left,
      right: readGroup(p, joinReplies),
    });
  } else {
    // A nested logical argument leaves its status in REPLY before the
    // outer command. Rejoin that value with the rest of the test.
    const pending = left && logicalResult(p, left);
    const commands = p.statementsUntil(() => p.is('('));
    if (pending) {
      commands.unshift(pending);
    }
    commands.push(node('While', { condition: p.arithmetic() }));
    const restored = joinReplies(commands);
    if (restored.length !== 1 || restored[0].kind !== 'While') {
      throw new SyntaxError(
        'Expected calls followed by a Bash test',
        p.peek().line
      );
    }
    condition = restored[0].condition;
  }
  p.skipLines();
  p.expect('}');
  return condition;
}

export function writeTest(e, keyword, condition, next) {
  if (needsGroup(condition)) {
    e.line(`${keyword} {`);
    groupBody(e, condition);
    e.line(`}; ${next}`);
  } else {
    e.line(`${keyword} (( ${e.expression(condition)} )); ${next}`);
  }
}

function needsGroup(condition) {
  let found = false;
  walk(condition, (term) => {
    found ||=
      ['TextItem', 'TextSlice', 'TextCompare'].includes(term.kind) ||
      term.kind === 'Call';
  });
  return found;
}

// Keep lifted commands inside the test and short-circuit at shell level.
function groupBody(e, condition) {
  e.depth += 1;
  if (
    condition.kind === 'Binary' &&
    ['and', 'or'].includes(condition.operator)
  ) {
    e.line('{');
    groupBody(e, condition.left);
    e.line(condition.operator === 'and' ? '} && {' : '} || {');
    groupBody(e, condition.right);
    e.line('}');
  } else {
    e.pending = undefined;
    const value = e.lift(condition);
    e.line(`(( ${e.expression(value)} ))`);
    e.pending = undefined;
  }
  e.depth -= 1;
}

// Convert a group status to a number in this shell. Command substitution
// would capture the functions' output and isolate changes to their state.
export function logicalReply(e, condition) {
  if (e.pending) {
    e.keep();
  }
  e.line('{');
  groupBody(e, condition);
  e.line('} && REPLY=1 || REPLY=0');
  e.pending = node('Name', { name: 'REPLY' });
  return e.pending;
}

export function readLogicalReply(p, joinReplies) {
  return logicalResult(p, readGroup(p, joinReplies));
}

function logicalResult(p, expression) {
  for (const [op, digit] of [
    ['&&', '1'],
    ['||', '0'],
  ]) {
    p.expect(op);
    p.expect('REPLY');
    p.expect('=');
    if (p.peek().type !== 'number' || String(p.peek().value) !== digit) {
      throw new SyntaxError('Expected Bash logical result', p.peek().line);
    }
    p.next();
  }
  return p.returns()
    ? node('Return', { value: expression })
    : node('Evaluate', { expression, bashLogical: true });
}
