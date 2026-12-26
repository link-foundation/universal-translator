import { ioOperations } from '../meta/io.js';
import { node, rewrite, walk } from '../meta/tree.js';
import { inheritOrigin } from '../translation/source-origins.js';
import { splitVersion } from './versions.js';
import { pathOperations, raiseArgumentCalls } from './io.js';

const imports = new Set([
  'import java.io.IOException',
  'import java.nio.file.Files',
  'import java.nio.file.Path',
  'import java.nio.file.Paths',
]);
const nioNames = new Set(['Files', 'Path', 'Paths']);
const runtimeNames = new Set(['CommonLibrary']);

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

function hasShadowingBinding(program, names) {
  let shadowed = false;
  walk(program, (item) => {
    if (
      ['Class', 'Declaration', 'Parameter', 'ForEach', 'Catch'].includes(
        item.kind
      )
    ) {
      shadowed ||= names.has(item.name) || names.has(item.variable);
    }
    if (item.kind === 'Function') {
      shadowed ||= item.parameters.some(({ name }) => names.has(name));
    }
  });
  return shadowed;
}

const runtimeCalls = new Map(pathOperations);
for (const [kind, spec] of ioOperations) {
  if (/^(Tcp|Thread)/u.test(kind)) {
    runtimeCalls.set(kind[0].toLowerCase() + kind.slice(1), { kind, ...spec });
  }
}
runtimeCalls.set('threadJoinWide', runtimeCalls.get('threadJoin'));

function pathCall(call) {
  if (call.callee?.startsWith('CommonLibrary.')) {
    const operation = runtimeCalls.get(
      call.callee.slice('CommonLibrary.'.length)
    );
    if (operation && call.arguments.length === operation.parameters.length) {
      return node(operation.kind, { arguments: call.arguments });
    }
  }
  return undefined;
}

function runtimeOperation(call) {
  const pathOperation = pathCall(call);
  if (pathOperation) {
    return pathOperation;
  }
  if (
    call.callee === 'CommonLibrary.readCharacter' &&
    call.arguments.length === 0
  ) {
    return node('ReadCharacter', { arguments: [] });
  }
  if (call.callee === 'CommonLibrary.readLine' && call.arguments.length === 0) {
    return node('ReadLine', { arguments: [] });
  }
  const [lines] = argumentsOf(call, 'CommonLibrary.readFileLines', 1);
  if (lines) {
    return node('ReadFileLines', { arguments: [lines] });
  }
  const [file] = argumentsOf(call, 'CommonLibrary.readFile', 1);
  if (file) {
    return node('ReadFile', { arguments: [file] });
  }
  const appended = argumentsOf(call, 'CommonLibrary.appendFile', 2);
  if (appended.length) {
    return node('AppendFile', { arguments: appended });
  }
  const textWrite = argumentsOf(call, 'CommonLibrary.writeFile', 2);
  if (textWrite.length) {
    return node('WriteFile', { arguments: textWrite });
  }
  const [path] = argumentsOf(
    call,
    call.callee === 'CommonLibrary.readWideFileBytes'
      ? call.callee
      : 'CommonLibrary.readFileBytes',
    1
  );
  if (path) {
    return node('ReadFileBytes', { arguments: [path] });
  }
  const [destination, contents] = argumentsOf(
    call,
    'CommonLibrary.writeFileBytes',
    2
  );
  return destination
    ? node('WriteFileBytes', { arguments: [destination, contents] })
    : call;
}

export function lowerJavaNio(program, { from } = {}) {
  const { id, version } = splitVersion(from ?? '');
  if (id !== 'java') {
    return program;
  }
  const imported = new Set(
    program.items
      .filter((item) => item.kind === 'Import')
      .map(({ text }) => text)
  );
  const resolveNio =
    version !== '1.4' &&
    imported.has('import java.nio.file.Files') &&
    imported.has('import java.nio.file.Paths') &&
    [...imported].every((item) => imports.has(item)) &&
    !hasShadowingBinding(program.items, nioNames);
  // Generated Java uses the common library in the unnamed package.
  const resolveRuntime =
    [...imported].every(
      (item) =>
        !item.startsWith('package ') && !/\.(?:CommonLibrary|\*)$/u.test(item)
    ) && !hasShadowingBinding(program.items, runtimeNames);
  if (!resolveNio && !resolveRuntime) {
    return program;
  }
  const pathImported = imported.has('import java.nio.file.Path');
  if (resolveRuntime) {
    program = raiseArgumentCalls(program, id);
  }
  const items = rewrite(program.items, (item) => {
    if (resolveNio && item.kind === 'Function') {
      return lowerMethod(item, pathImported);
    }
    return resolveRuntime && item.kind === 'Call'
      ? runtimeOperation(item)
      : item;
  });
  return inheritOrigin({ ...program, items }, program);
}
