import { node, rewrite, walk } from '../meta/tree.js';
import { inheritOrigin } from '../translation/source-origins.js';
import { splitVersion } from './versions.js';

function isBuilderDeclaration(statement) {
  const { value } = statement;
  return (
    statement.kind === 'Declaration' &&
    statement.type === 'source:StringBuilder' &&
    value?.kind === 'Call' &&
    value.callee === 'new StringBuilder' &&
    value.arguments.length === 0
  );
}

function analyzeSource(items) {
  const functions = new Map();
  const calls = new Map();
  let standardBuilder = true;
  let hasCandidate = false;
  walk(items, (item) => {
    if (
      (item.kind === 'Import' &&
        item.text !== 'import java.lang.StringBuilder') ||
      (item.kind === 'Class' && ['StringBuilder', 'String'].includes(item.name))
    ) {
      standardBuilder = false;
    } else if (item.kind === 'Function') {
      functions.set(item.name, (functions.get(item.name) ?? 0) + 1);
    } else if (item.kind === 'Call') {
      const name = item.callee.split('.').at(-1);
      if (!calls.has(name)) {
        calls.set(name, []);
      }
      calls.get(name).push(item.arguments);
    } else if (isBuilderDeclaration(item)) {
      hasCandidate = true;
    }
  });
  return { functions, calls, standardBuilder, hasCandidate };
}

// Java permits null even for a parameter declared as String. In a closed
// source program, unchanged parameters with only literal callers are safe.
function literalParameters(method, { functions, calls }) {
  const sites = calls.get(method.name);
  if (functions.get(method.name) !== 1 || !sites?.length) {
    return new Set();
  }
  const names = new Set(
    method.parameters
      .filter(
        ({ type }, index) =>
          type === 'text' && sites.every((args) => args[index]?.kind === 'Text')
      )
      .map(({ name }) => name)
  );
  walk(method.body, (item) => {
    if (item.kind !== 'Name' && item.kind !== 'Call') {
      names.delete(item.name);
      names.delete(item.variable);
    }
  });
  return names;
}

function mayUseBuilderIdentity(item, name) {
  return (
    ['Lambda', 'BlockLambda', 'Class', 'Function'].includes(item.kind) ||
    (typeof item.name === 'string' && item.name.split(/\.|::/u)[0] === name) ||
    item.variable === name
  );
}

function privateBuilder(statements, index, name, literals) {
  const prefix = `${name}.`;
  const append = `${prefix}append`;
  const snapshot = `${prefix}toString`;
  let valid = true;
  let appends = 0;
  let appendStatements = 0;
  const isSnapshot = (item) =>
    item.kind === 'Call' && item.callee === snapshot && !item.arguments.length;
  statements.forEach((statement, position) => {
    if (position === index) {
      return;
    }
    walk(statement, (item) => {
      if (mayUseBuilderIdentity(item, name)) {
        valid = false;
      } else if (item.kind === 'Call' && item.callee.startsWith(prefix)) {
        if (position < index) {
          valid = false;
        } else if (item.callee === append && item.arguments.length === 1) {
          const [value] = item.arguments;
          appends += 1;
          valid &&=
            value.kind === 'Text' ||
            (value.kind === 'Name' && literals.has(value.name)) ||
            isSnapshot(value);
        } else {
          valid &&= isSnapshot(item);
        }
      } else if (
        item.kind === 'Evaluate' &&
        item.expression?.callee === append
      ) {
        appendStatements += 1;
      }
    });
  });
  return valid && appends === appendStatements;
}

function lowerMethod(method, source) {
  const { statements } = method.body;
  if (!statements.some(isBuilderDeclaration)) {
    return method;
  }
  const literals = literalParameters(method, source);
  const builders = new Set();
  for (const [index, statement] of statements.entries()) {
    if (
      isBuilderDeclaration(statement) &&
      privateBuilder(statements, index, statement.name, literals)
    ) {
      builders.add(statement.name);
    }
  }
  if (!builders.size) {
    return method;
  }
  return rewrite(method, (item) => {
    if (isBuilderDeclaration(item) && builders.has(item.name)) {
      return {
        ...item,
        type: 'text',
        value: node('Text', { value: '', type: 'text' }),
      };
    }
    if (item.kind === 'Call') {
      const [name, member] = item.callee.split('.');
      if (member === 'toString' && builders.has(name)) {
        return node('Name', { name, type: 'text' });
      }
    }
    if (item.kind === 'Evaluate' && item.expression?.kind === 'Call') {
      const [name, member] = item.expression.callee.split('.');
      if (member === 'append' && builders.has(name)) {
        return node('Assignment', {
          name,
          operator: '=',
          value: node('Interpolation', {
            parts: [
              node('Name', { name, type: 'text' }),
              item.expression.arguments[0],
            ],
            type: 'text',
          }),
        });
      }
    }
    return item;
  });
}

export function lowerJavaStringBuilders(source, { from } = {}) {
  if (!from || splitVersion(from).id !== 'java') {
    return source;
  }
  const context = analyzeSource(source.items);
  return context.standardBuilder && context.hasCandidate
    ? inheritOrigin(
        {
          ...source,
          items: rewrite(source.items, (item) =>
            item.kind === 'Function' ? lowerMethod(item, context) : item
          ),
        },
        source
      )
    : source;
}
