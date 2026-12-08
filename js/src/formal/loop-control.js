import {
  currentLoopContinue,
  currentLoopControl,
  loopControlError,
} from '../meta/loop-control.js';

const conventional = new Set([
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
  return ['break', 'continue'].find(
    (action) => loopControlWord(id, action) === word
  );
}

export function rejectContinueBeforeUpdate(value) {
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
