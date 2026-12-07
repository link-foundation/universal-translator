import { node, rewrite, walk } from '../meta/tree.js';
import { inheritOrigin } from '../translation/source-origins.js';
import { splitVersion } from './versions.js';

const imports = new Set([
  'import java.io.IOException',
  'import java.nio.file.Files',
  'import java.nio.file.Path',
  'import java.nio.file.Paths',
]);
const nioNames = new Set(['Files', 'Path', 'Paths']);

export function portableJavaPath(value) {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    !value.includes('\\') &&
    !value.includes('\0') &&
    !value.includes('//') &&
    !value.endsWith('/')
  );
}

function argumentsOf(value, callee, count) {
  return value?.kind === 'Call' &&
    value.callee === callee &&
    value.arguments.length === count
    ? value.arguments
    : [];
}

function alias(value, bindings, type) {
  if (value?.kind === 'Name' && bindings.get(value.name) === type) {
    return inheritOrigin(node('Name', { name: value.name, type }), value);
  }
}

function pathValue(value, bindings) {
  const [literal] = argumentsOf(value, 'Paths.get', 1);
  return literal?.kind === 'Text' && portableJavaPath(literal.value)
    ? literal
    : alias(value, bindings, 'text');
}

function byteValue(value, bindings) {
  const [argument] = argumentsOf(value, 'Files.readAllBytes', 1);
  const path = pathValue(argument, bindings);
  return path
    ? inheritOrigin(node('ReadFileBytes', { arguments: [path] }), value)
    : alias(value, bindings, 'array');
}

function writeArguments(value, bindings) {
  const [argument, contents] = argumentsOf(value, 'Files.write', 2);
  const path = pathValue(argument, bindings);
  const bytes = byteValue(contents, bindings);
  return path && bytes ? [path, bytes] : undefined;
}

function writeStatement(args, source) {
  return inheritOrigin(
    node('Evaluate', {
      expression: node('WriteFileBytes', { arguments: args }),
    }),
    source
  );
}

function lowerDeclaration(statement, bindings, pathImported) {
  if (statement.type === 'source:byte [ ]') {
    const value = byteValue(statement.value, bindings);
    return value && { type: 'array', value };
  }
  if (statement.type === 'source:Path' && pathImported) {
    const write = writeArguments(statement.value, bindings);
    const value = write ? write[0] : pathValue(statement.value, bindings);
    return value && { type: 'text', value, write };
  }
}

// Keep file handles and signed byte arrays local to validated NIO statements.
// If another statement could inspect a value or change control flow, leave the
// method intact and let the normal source rules handle it.
function lowerMethod(method, pathImported) {
  if (!method.body) {
    return method;
  }
  const bindings = new Map();
  const statements = [];
  let usesNio = false;
  for (const statement of method.body.statements) {
    if (['Blank', 'Comment'].includes(statement.kind)) {
      statements.push(statement);
      continue;
    }
    if (statement.kind === 'Evaluate') {
      const args = writeArguments(statement.expression, bindings);
      if (!args) {
        return method;
      }
      statements.push(writeStatement(args, statement));
      usesNio = true;
      continue;
    }
    if (statement.kind !== 'Declaration' || bindings.has(statement.name)) {
      return method;
    }
    const lowered = lowerDeclaration(statement, bindings, pathImported);
    if (!lowered) {
      return method;
    }
    const { type, value, write } = lowered;
    if (write) {
      statements.push(writeStatement(write, statement));
    }
    statements.push(inheritOrigin({ ...statement, type, value }, statement));
    bindings.set(statement.name, type);
    usesNio ||= statement.value.kind === 'Call';
  }
  return usesNio
    ? inheritOrigin(
        {
          ...method,
          body: inheritOrigin({ ...method.body, statements }, method.body),
        },
        method
      )
    : method;
}

export function lowerJavaNio(program, { from } = {}) {
  const { id, version } = splitVersion(from ?? '');
  if (id !== 'java' || version === '1.4') {
    return program;
  }
  const imported = new Set(
    program.items
      .filter((item) => item.kind === 'Import')
      .map(({ text }) => text)
  );
  const pathImported = imported.has('import java.nio.file.Path');
  if (
    !imported.has('import java.nio.file.Files') ||
    !imported.has('import java.nio.file.Paths') ||
    [...imported].some((item) => !imports.has(item))
  ) {
    return program;
  }
  let shadowed = false;
  walk(program, (item) => {
    if (['Class', 'Declaration', 'Parameter'].includes(item.kind)) {
      shadowed ||= nioNames.has(item.name);
    }
    if (item.kind === 'Function') {
      shadowed ||= item.parameters.some(({ name }) => nioNames.has(name));
    }
  });
  return shadowed
    ? program
    : rewrite(program, (item) =>
        item.kind === 'Function' ? lowerMethod(item, pathImported) : item
      );
}
