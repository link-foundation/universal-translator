// Check the source bindings before mutability is inferred from usage.
// A const binding is immutable, even when its array elements are writable.
import { neutralName } from '../meta/names.js';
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

// A file declaration becomes a local of main. Only allow reads where the
// declaration will still be visible, and reject rebinding in any scope.
export function validateLiteralConstants(tree, constants, tokens) {
  if (!constants) {
    return;
  }
  const owner = (spelling) => spelling?.split('.')[0];
  const seen = new Set();
  const reject = (line = constants.values().next().value) => {
    throw new SyntaxError(
      'Unsupported constant write, shadowing or scope',
      line
    );
  };
  const names = new Map(
    Array.from(constants.keys(), (key) => [neutralName(key), key])
  );
  for (const token of tokens) {
    if (token.type === 'name') {
      const expected = names.get(neutralName(token.value));
      if (expected !== undefined && expected !== token.value) {
        reject(token.line);
      }
    }
  }
  function statements(lines, visible) {
    const local = new Set(visible);
    for (const statement of lines) {
      if (statement.kind === 'Declaration' && constants.has(statement.name)) {
        if (seen.has(statement.name)) {
          reject(constants.get(statement.name));
        }
        seen.add(statement.name);
        local.add(statement.name);
      } else {
        visit(statement, local);
      }
    }
  }
  function visit(current, visible) {
    if (!current || typeof current !== 'object') {
      return;
    }
    if (['SourceProgram', 'Block'].includes(current.kind)) {
      statements(current.items ?? current.statements, visible);
      return;
    }
    if (
      constants.has(current.variable) ||
      constants.has(owner(current.callee)) ||
      (constants.has(owner(current.name)) &&
        (current.kind !== 'Name' || !visible.has(current.name)))
    ) {
      const line = sourceOrigin(current)?.lines[0];
      reject(line === undefined ? undefined : line + 1);
    }
    const scope =
      current.kind === 'Function' && current.name !== 'main'
        ? new Set()
        : visible;
    for (const part of Object.values(current)) {
      visit(part, scope);
    }
  }
  visit(tree, new Set());
  if (seen.size !== constants.size) {
    reject();
  }
}
