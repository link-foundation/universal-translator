import { sourceOrigin } from '../translation/source-origins.js';
import { SyntaxError } from './lexer.js';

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
const loops = new Set(['While', 'CountingLoop', 'ForEach']);
const scopes = new Set(['Function', 'Lambda', 'Method', 'Class']);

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
  const inBody = loops.has(value.kind);
  const local = !scopes.has(value.kind) && insideLoop;
  for (const [field, child] of Object.entries(value)) {
    visitLoopScope(child, (inBody && field === 'body') || local, onControl);
  }
}

function controlError(statement, message) {
  return new SyntaxError(message, sourceOrigin(statement)?.lines[0]);
}

export function validateLoopControl(tree) {
  visitLoopScope(tree, false, (statement, insideLoop) => {
    if (!insideLoop) {
      throw controlError(
        statement,
        `${statement.action} requires an enclosing loop`
      );
    }
  });
}

function currentLoopControl(value, action) {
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
    loops.has(value.kind) ||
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

export function rejectContinueBeforeUpdate(value) {
  const statement = currentLoopContinue(value);
  if (statement) {
    throw controlError(
      statement,
      'continue in a non-counting for loop requires a loop update'
    );
  }
}

export function rejectSwitchBreak(value) {
  const statement = currentLoopControl(value, 'break');
  if (statement) {
    throw controlError(statement, 'Unsupported break from a Go switch');
  }
}
