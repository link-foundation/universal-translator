// Check the source bindings before mutability is inferred from usage.
// A const binding is immutable, even when its array elements are writable.
import { SyntaxError } from '../translation/source-syntax.js';
import { sourceOrigin } from '../translation/source-origins.js';

function localBindings(node) {
  const local = new Map();
  for (const parameter of node.parameters ?? []) {
    local.set(parameter.name, false);
  }
  if (node.kind === 'ForEach' || node.kind === 'CountingLoop') {
    local.set(node.variable, false);
  }
  const lines = node.kind === 'SourceProgram' ? node.items : node.statements;
  for (const line of lines ?? []) {
    if (line.kind === 'Declaration') {
      local.set(line.name, line.mutable === false);
    }
  }
  return local;
}

function writtenName(node) {
  if (node.kind === 'Assignment' || node.kind === 'AssignmentExpression') {
    return node.name;
  }
  if (node.kind === 'Update' && node.operand.kind === 'Name') {
    return node.operand.name;
  }
  return undefined;
}

export function validateConstantWrites(tree, language) {
  if (!['javascript', 'typescript'].includes(language)) {
    return;
  }
  const scopes = [];
  function visit(node) {
    if (!node || typeof node !== 'object') {
      return;
    }
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    const key = writtenName(node);
    if (key && scopes.findLast((scope) => scope.has(key))?.get(key)) {
      throw new SyntaxError(
        `Cannot reassign constant ${key}`,
        sourceOrigin(node)?.lines[0]
      );
    }
    const bindings = localBindings(node);
    if (bindings.size) {
      scopes.push(bindings);
    }
    Object.values(node).forEach(visit);
    if (bindings.size) {
      scopes.pop();
    }
  }
  visit(tree);
}
