import { sourceOrigin } from '../translation/source-origins.js';
import { SyntaxError } from '../translation/source-syntax.js';

const loops = new Set(['While', 'CountingLoop', 'ForEach']);
const scopes = new Set(['Function', 'Lambda', 'Method', 'Class']);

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
