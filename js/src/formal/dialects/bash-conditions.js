import { node, number, walk } from '../../meta/tree.js';
import { bashRealHelper } from '../../meta/real-reductions.js';
import { SyntaxError } from '../lexer.js';
import { adjacent } from './bash-output.js';

// Equality of two quoted words is bytewise. Unlike [[ ... == ... ]],
// test is independent of the shell's pattern and nocasematch options.
function readEquality(p) {
  const joined = () => adjacent(p.peek(-1), p.peek());
  function operand() {
    if (p.peek().type !== 'text' || joined()) {
      throw new SyntaxError('Expected quoted Bash word', p.peek().line);
    }
    return p.word();
  }
  p.expect('builtin');
  p.expect('test');
  const first = operand();
  if (joined()) {
    throw new SyntaxError(
      'Expected a separate Bash test operator',
      p.peek().line
    );
  }
  const equal = p.accept('=');
  if (!equal) {
    p.expect('!=');
  }
  const second = operand();
  return node('Binary', {
    operator: equal ? 'equal' : 'notEqual',
    left: node('TextCompare', { arguments: [first, second] }),
    right: number(0),
  });
}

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
  } else if (
    !left &&
    p.is('builtin') &&
    p.is('test', 1) &&
    !p.hasBuiltinOverride('builtin')
  ) {
    condition = readEquality(p);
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
      term.kind === 'Call' ||
      Boolean(bashRealHelper(term));
  });
  return found;
}

function indexedEquality(e, condition) {
  const { left, right, operator } = condition;
  if (
    condition.kind !== 'Binary' ||
    !['equal', 'notEqual'].includes(operator) ||
    left.kind !== 'TextCompare' ||
    right.kind !== 'Number' ||
    right.value !== 0
  ) {
    return undefined;
  }
  const args = left.arguments;
  if (!args.some((arg) => arg.kind === 'Index')) {
    return undefined;
  }
  let pure = true;
  for (const arg of args) {
    walk(arg, (term) => {
      if (!['Name', 'Number', 'Text', 'Index', 'Binary'].includes(term.kind)) {
        pure = false;
      }
    });
  }
  if (!pure) {
    return undefined;
  }
  const words = args.map((value) => e.word(value));
  if (!words.every((word) => /^["']/u.test(word))) {
    return undefined;
  }
  return `builtin test ${words[0]} ${operator === 'equal' ? '=' : '!='} ${words[1]}`;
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
    e.line(
      indexedEquality(e, condition) ??
        `(( ${e.expression(e.lift(condition))} ))`
    );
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
