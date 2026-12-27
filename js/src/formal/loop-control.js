import {
  currentLoopContinue,
  currentLoopControl,
  loopControlError,
} from '../meta/loop-control.js';

const conventional = new Set([
  'blood',
  'c',
  'cpp',
  'csharp',
  'd',
  'dart',
  'gml',
  'go',
  'groovy',
  'java',
  'javascript',
  'julia',
  'kotlin',
  'kova',
  'lean',
  'matlab',
  'nim',
  'objc',
  'php',
  'python',
  'rust',
  'swift',
  'typescript',
  'zig',
]);

const specialized = new Map([
  ['ada', { break: 'exit' }],
  ['bash', { break: 'builtin break', continue: 'builtin continue' }],
  ['fortran', { break: 'exit', continue: 'cycle' }],
  // Lua 5.1 requires break to be the last statement of its block.
  ['lua', { break: 'do break end' }],
  ['pascal', { break: 'System.Break', continue: 'System.Continue' }],
  ['perl', { break: 'last', continue: 'next' }],
  ['r', { break: 'break', continue: 'next' }],
  ['ruby', { break: 'break', continue: 'next' }],
]);

export function loopControlWord(id, action) {
  if (action !== 'break' && action !== 'continue') {
    return undefined;
  }
  return conventional.has(id) ? action : specialized.get(id)?.[action];
}

export function loopControlAction(id, word) {
  if (id === 'elixir' && [':ut_break', ':ut_continue'].includes(word)) {
    return word.slice(4);
  }
  if (id === 'lua' && word === 'break') {
    return 'break';
  }
  return ['break', 'continue'].find(
    (action) => loopControlWord(id, action) === word
  );
}

export function readLoopControl(parser, word) {
  if (
    parser.syntax.id === 'lua' &&
    word === 'do' &&
    parser.peek(1).value === 'break' &&
    parser.peek(2).value === 'end'
  ) {
    parser.next();
    parser.next();
    parser.next();
    parser.endStatement();
    return 'break';
  }
  const action = loopControlAction(
    parser.syntax.family ?? parser.syntax.id,
    word
  );
  if (action) {
    parser.next();
    parser.endStatement();
  }
  return action;
}

// Only insert the update on paths handled by updateBeforeContinue.
// In particular an update must not run ahead of a finally block.
export function checkContinueBeforeUpdate(value) {
  if (value.kind === 'Block' || value.kind === 'Statements') {
    for (const child of value.statements) {
      if (child.kind !== 'LoopControl') {
        checkContinueBeforeUpdate(child);
      }
    }
    return;
  }
  if (value.kind === 'If') {
    checkContinueBeforeUpdate(value.then);
    if (value.otherwise) {
      checkContinueBeforeUpdate(value.otherwise);
    }
    return;
  }
  const statement = currentLoopContinue(value);
  if (statement) {
    throw loopControlError(
      statement,
      'continue in a non-counting for loop requires a loop update'
    );
  }
}

export function rejectSwitchBreak(value) {
  const statement = currentLoopControl(value, 'break');
  if (statement) {
    throw loopControlError(statement, 'Unsupported break from a Go switch');
  }
}
