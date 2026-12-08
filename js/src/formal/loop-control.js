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
  'go',
  'groovy',
  'java',
  'javascript',
  'julia',
  'kotlin',
  'nim',
  'objc',
  'php',
  'python',
  'rust',
  'swift',
  'typescript',
]);

export function loopControlWord(id, action) {
  if (action !== 'break' && action !== 'continue') {
    return undefined;
  }
  if (id === 'r' || id === 'ruby') {
    return action === 'continue' ? 'next' : 'break';
  }
  if (id === 'fortran') {
    return action === 'continue' ? 'cycle' : 'exit';
  }
  if (id === 'pascal') {
    return action === 'continue' ? 'System.Continue' : 'System.Break';
  }
  return conventional.has(id) ? action : undefined;
}

export function loopControlAction(id, word) {
  const action = word === 'next' ? 'continue' : word;
  return loopControlWord(id, action) === word ? action : undefined;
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
