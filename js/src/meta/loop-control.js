import {
  combineOrigins,
  inheritOrigin,
  sourceOrigin,
  withOrigin,
} from '../translation/source-origins.js';
import { SyntaxError } from '../translation/source-syntax.js';
import { block, rewrite, walk } from './tree.js';

const loops = new Set([
  'While',
  'CountingLoop',
  'ForEach',
  'RattleFor',
  'RattleLoop',
]);
function isLoop(value) {
  return (
    loops.has(value.kind) ||
    (value.kind === 'RattleBlock' && value.loop === true)
  );
}
const scopes = new Set([
  'Function',
  'Lambda',
  'Method',
  'Class',
  'RattleClosure',
  'RattleMethod',
]);

// A range captures its end once. A classic loop retests the condition
// after each update, so both the counter and the bound must be stable
// within the body, and the bound must not refer to the counter.
export function stableLoopBound(
  variable,
  bound,
  statements,
  lengthMethods = []
) {
  const names = new Set();
  const indexed = new Set();
  walk(bound, (item) => {
    // At parse time values.length is one name. Lifting sees a Length
    // node with a Name child after array operations have been resolved.
    if (item.kind === 'Name') {
      names.add(item.name.split('.')[0]);
    }
    if (item.kind === 'Call' && item.callee.includes('.')) {
      names.add(item.callee.split('.')[0]);
    }
    if (item.kind === 'Index') {
      indexed.add(item.array.name);
    }
  });
  if (names.has(variable)) {
    return false;
  }
  names.add(variable);
  let stable = true;
  walk(statements, (item) => {
    if (changesBound(item, names, indexed, lengthMethods)) {
      stable = false;
    }
  });
  return stable;
}

function changesBound(item, names, indexed, lengthMethods) {
  switch (item.kind) {
    case 'Assignment':
      return names.has(item.name);
    case 'IndexAssignment':
      return indexed.has(item.name);
    case 'ArrayAppend':
      return names.has(item.array.name);
    case 'Call': {
      // A nullary library length read can still be overloaded before typing.
      // Other receiver methods may mutate the array before the next test.
      const [receiver, method, nested] = item.callee.split('.');
      const read =
        !nested && !item.arguments.length && lengthMethods.includes(method);
      return method && !read && names.has(receiver);
    }
    default:
      return false;
  }
}

function visitLoopScope(value, insideLoop, onControl) {
  if (Array.isArray(value)) {
    value.forEach((item) => visitLoopScope(item, insideLoop, onControl));
    return;
  }
  if (!value || typeof value !== 'object') {
    return;
  }
  if (value.kind === 'LoopControl') {
    onControl(value, insideLoop);
    return;
  }
  const inBody = isLoop(value);
  const local = !scopes.has(value.kind) && insideLoop;
  for (const [field, child] of Object.entries(value)) {
    visitLoopScope(child, (inBody && field === 'body') || local, onControl);
  }
}

export function loopControlError(statement, message) {
  return new SyntaxError(message, sourceOrigin(statement)?.lines[0]);
}

export function validateLoopControl(tree) {
  visitLoopScope(tree, false, (statement, insideLoop) => {
    if (!insideLoop) {
      throw loopControlError(
        statement,
        `${statement.action} requires an enclosing loop`
      );
    }
  });
}

export function currentLoopControl(value, action) {
  if (Array.isArray(value)) {
    for (const item of value) {
      const statement = currentLoopControl(item, action);
      if (statement) {
        return statement;
      }
    }
    return undefined;
  }
  if (
    !value ||
    typeof value !== 'object' ||
    isLoop(value) ||
    scopes.has(value.kind)
  ) {
    return undefined;
  }
  if (value.kind === 'LoopControl' && value.action === action) {
    return value;
  }
  return currentLoopControl(Object.values(value), action);
}

export function currentLoopContinue(value) {
  return currentLoopControl(value, 'continue');
}

// Apply a loop update before each restart owned by this body.
export function updateBeforeContinue(branch, update) {
  if (branch.kind === 'If') {
    updateBeforeContinue(branch.then, update);
    if (branch.otherwise) {
      updateBeforeContinue(branch.otherwise, update);
    }
  } else if (branch.kind === 'Block' || branch.kind === 'Statements') {
    branch.statements = branch.statements.flatMap((statement) => {
      if (statement.kind === 'LoopControl' && statement.action === 'continue') {
        return [update(), statement];
      }
      updateBeforeContinue(statement, update);
      return [statement];
    });
  }
}

export const usesConditionalRestart = (language) =>
  ['ada', 'lua', 'rocq', 'scala'].includes(language);

const isContinue = (statement) =>
  statement?.kind === 'LoopControl' && statement.action === 'continue';

const executable = (statement) =>
  statement.kind !== 'Comment' && statement.kind !== 'Blank';

// Only move statements whose bindings are unaffected by a new branch scope.
function canMoveToBranch(statement) {
  switch (statement.kind) {
    case 'Block':
      return statement.statements.every(canMoveToBranch);
    case 'If':
      return (
        canMoveToBranch(statement.then) &&
        (!statement.otherwise || canMoveToBranch(statement.otherwise))
      );
    case 'While':
    case 'CountingLoop':
    case 'ForEach':
      return canMoveToBranch(statement.body);
    default:
      return [
        'Comment',
        'Blank',
        'Assignment',
        'IndexAssignment',
        'ArrayAppend',
        'Evaluate',
        'LoopControl',
        'Print',
        'Return',
      ].includes(statement.kind);
  }
}

function standaloneComment(statement) {
  if (statement?.kind !== 'Comment' || !statement.trailing) {
    return statement;
  }
  const standalone = { ...statement };
  delete standalone.trailing;
  return inheritOrigin(standalone, statement);
}

function withoutTailContinue(branch) {
  const index = branch.statements.findLastIndex(executable);
  if (!isContinue(branch.statements[index])) {
    return undefined;
  }
  const statements = branch.statements.slice();
  statements.splice(index, 1);
  if (statements[index]?.kind === 'Comment') {
    statements[index] = standaloneComment(statements[index]);
  }
  return inheritOrigin({ ...branch, statements }, branch);
}

function lowerTail(branch) {
  if (branch.kind !== 'If') {
    return lowerIteration(branch);
  }
  const lowered = { ...branch, then: lowerIteration(branch.then) };
  if (branch.otherwise) {
    lowered.otherwise = lowerTail(branch.otherwise);
  }
  return inheritOrigin(lowered, branch);
}

// Falling through a loop body begins the next iteration. For a conditional
// restart, the suffix runs on the false path.
function lowerIteration(branch) {
  let reversed = [];
  let atEnd = true;
  let movable = true;
  for (let index = branch.statements.length - 1; index >= 0; index--) {
    const statement = branch.statements[index];
    if (atEnd && isContinue(statement)) {
      if (reversed.length) {
        reversed[reversed.length - 1] = standaloneComment(reversed.at(-1));
      }
      continue;
    }
    const then =
      statement.kind === 'If' && !statement.otherwise && movable && !atEnd
        ? withoutTailContinue(statement.then)
        : undefined;
    if (then) {
      const suffix = reversed.reverse();
      const otherwise = withOrigin(
        block(suffix),
        combineOrigins(suffix.map(sourceOrigin))
      );
      reversed = [
        inheritOrigin(
          { ...statement, then: lowerIteration(then), otherwise },
          statement
        ),
      ];
    } else {
      reversed.push(
        statement.kind === 'If' && atEnd ? lowerTail(statement) : statement
      );
    }
    movable &&= canMoveToBranch(statement);
    atEnd &&= !executable(statement);
  }
  return inheritOrigin({ ...branch, statements: reversed.reverse() }, branch);
}

export function lowerConditionalRestarts(program, enabled = true) {
  if (!enabled) {
    return program;
  }
  return rewrite(program, (statement) => {
    if (isLoop(statement) && currentLoopContinue(statement.body)) {
      statement.body = lowerIteration(statement.body);
    }
    return statement;
  });
}
