import { functionType } from '../meta/callables.js';
import { SyntaxError } from './lexer.js';
import { sourceType } from './type-metadata.js';
// Named functions use different syntax as values and as calls. Keep the
// distinction while the lexer still has the sigil and the original spans.
import { name, node, rewrite, walk } from '../meta/tree.js';
import { inheritOrigin } from '../translation/source-origins.js';

// A sigil distinguishes Perl and PHP variables from reserved words.
export function sigiled(token) {
  return (
    token.type === 'name' &&
    !token.quote &&
    token.rawSpan?.[0] < token.span?.[0]
  );
}

function phpBindings(parser) {
  const ids = new Set();
  parser.expect('(');
  while (!parser.is(')')) {
    if (!sigiled(parser.peek()) || ids.has(parser.peek().value)) {
      throw new SyntaxError(
        'Expected distinct PHP variables',
        parser.peek().line
      );
    }
    ids.add(parser.expectName());
    if (!parser.accept(',')) {
      break;
    }
  }
  parser.expect(')');
  return ids;
}

// Only read lexical captures by value. Dropping a missing use(...) would
// silently bind an undefined local to the same name in the outer scope.
export function phpLambda(parser) {
  const line = parser.peek().line;
  const params = phpBindings(parser);
  const captures = parser.accept('use') ? phpBindings(parser) : new Set();
  const result = parser.lambdaBlock([...params].map((id) => ({ name: id })));
  const free = new Set();
  walk(result.body, (part) => {
    if (part.kind === 'Name' && !params.has(part.name)) {
      free.add(part.name);
    }
  });
  if (
    result.kind !== 'Lambda' ||
    free.size !== captures.size ||
    [...free].some((id) => !captures.has(id))
  ) {
    throw new SyntaxError(
      'Expected PHP value captures to match the closure body',
      line
    );
  }
  return result;
}

// Named and anonymous Perl subs bind arguments in the first statement.
export function bodyParameters(body, parameters) {
  return body.statements[0]?.kind === 'Parameters'
    ? body.statements.shift().names.map((id) => ({ name: id }))
    : parameters;
}

export function callbackPrimary(parser) {
  const { id } = parser.syntax;
  if (id === 'java') {
    return javaReference(parser);
  }
  if (
    id === 'perl' &&
    parser.is('\\') &&
    parser.is('&', 1) &&
    parser.peek(2).type === 'name' &&
    !sigiled(parser.peek(2))
  ) {
    parser.position += 2;
    return node('FunctionReference', { name: parser.next().value });
  }
  if (id === 'ruby') {
    return rubyMethod(parser);
  }
  const arrow = id === 'perl' && parser.is('->', 1) && parser.is('(', 2);
  if (
    (arrow || (id === 'php' && parser.is('(', 1))) &&
    sigiled(parser.peek())
  ) {
    const target = name(parser.next().value);
    if (arrow) {
      parser.next();
    }
    return node('Invoke', { target, arguments: parser.callArguments() });
  }
  return undefined;
}

function rubyMethod(parser) {
  if (
    parser.is('method') &&
    parser.is('(', 1) &&
    parser.is(':', 2) &&
    parser.peek(3).type === 'name' &&
    parser.is(')', 4)
  ) {
    parser.position += 3;
    const method = parser.next().value;
    parser.next();
    return node('FunctionReference', { name: method });
  }
  return undefined;
}

// A stored string may be printed or compared as well as invoked. Only
// convert a single binding when every read in this scope is a callback.
function phpStored(body, functions, invoked) {
  const reads = new Map();
  const calls = new Map();
  const writes = new Map();
  const count = (map, id) => map.set(id, (map.get(id) ?? 0) + 1);
  walk(body, (part) => {
    if (part.kind === 'Name') {
      count(reads, part.name);
    } else if (part.kind === 'Assignment') {
      count(writes, part.name);
    } else if (part.kind === 'Invoke' && part.target.kind === 'Name') {
      count(calls, part.target.name);
    } else if (part.kind === 'Call') {
      const positions = invoked.get(part.callee);
      part.arguments.forEach((value, i) => {
        if (positions?.[i] && value.kind === 'Name') {
          count(calls, value.name);
        }
      });
    }
  });
  for (const part of body.statements) {
    const { name: id, value } = part;
    if (
      part.kind === 'Assignment' &&
      part.operator === '=' &&
      writes.get(id) === 1 &&
      calls.has(id) &&
      calls.get(id) === reads.get(id) &&
      value.kind === 'Text' &&
      functions.has(value.value)
    ) {
      part.value = inheritOrigin(
        node('FunctionReference', { name: value.value }),
        value
      );
    }
  }
}

// PHP also accepts strings as callable names. Only interpret one in a
// parameter position invoked as $parameter(...), with a local definition.
function phpCallbacks(program) {
  const functions = new Set(program.functions.map((item) => item.name));
  const invoked = new Map();
  for (const item of program.functions) {
    const targets = new Set();
    walk(item.body, (part) => {
      if (part.kind === 'Invoke' && part.target.kind === 'Name') {
        targets.add(part.target.name);
      }
    });
    if (targets.size) {
      invoked.set(
        item.name,
        item.parameters.map((p) => targets.has(p.name))
      );
    }
  }
  if (!functions.size) {
    return program;
  }
  return rewrite(program, (part) => {
    if (part.kind === 'Program' || part.kind === 'Function') {
      phpStored(
        part.kind === 'Program' ? part.main : part.body,
        functions,
        invoked
      );
    }
    const positions = part.kind === 'Call' && invoked.get(part.callee);
    if (!positions) {
      return part;
    }
    const args = part.arguments.map((value, i) =>
      positions[i] && value.kind === 'Text' && functions.has(value.value)
        ? inheritOrigin(node('FunctionReference', { name: value.value }), value)
        : value
    );
    return { ...part, arguments: args };
  });
}

// Keep ordinary .call and .invoke methods intact. Follow a lambda or method
// reference through a local binding, a function result or a parameter.
function isCallback(value, functions, factories, locals) {
  switch (value?.kind) {
    case 'Lambda':
    case 'BlockLambda':
      return true;
    case 'FunctionReference':
      return functions.has(value.name);
    case 'Name':
      return locals.has(value.name);
    case 'Call':
      return factories.has(value.callee);
    default:
      return false;
  }
}

function storedCallbacks(body, functions, factories) {
  const locals = new Set();
  for (const part of body.statements) {
    if (['Assignment', 'Declaration'].includes(part.kind)) {
      if (isCallback(part.value, functions, factories, locals)) {
        locals.add(part.name);
      } else {
        locals.delete(part.name);
      }
    }
  }
  return locals;
}

function methodReceivers(program, functions, factories) {
  const receivers = new Map();
  const scopes = [...program.functions, { name: '', body: program.main }];
  for (const { name: id, body } of scopes) {
    const locals = storedCallbacks(body, functions, factories);
    receivers.set(id, locals);
  }
  for (const { name: id, body } of scopes) {
    walk(body, (part) => {
      if (part.kind !== 'Call') {
        return;
      }
      const params = functions.get(part.callee)?.parameters;
      part.arguments.forEach((value, i) => {
        if (
          params?.[i] &&
          isCallback(value, functions, factories, receivers.get(id))
        ) {
          receivers.get(part.callee).add(params[i].name);
        }
      });
    });
  }
  return receivers;
}

function raiseInvocations(body, suffix, ids, factories) {
  return rewrite(body, (item) => {
    if (item.kind !== 'Call' || !item.callee.endsWith(suffix)) {
      return item;
    }
    const target = item.callee.slice(0, -suffix.length);
    if (ids.has(target)) {
      return node('Invoke', {
        target: name(target),
        arguments: item.arguments,
      });
    }
    const [receiver, ...args] = item.arguments;
    if (
      !target &&
      receiver?.kind === 'Call' &&
      factories.has(receiver.callee)
    ) {
      return node('Invoke', { target: receiver, arguments: args });
    }
    return item;
  });
}

export function readCallbacks(program, id) {
  if (id === 'php') {
    return phpCallbacks(program);
  }
  if (id !== 'ruby' && id !== 'java') {
    return program;
  }
  const functions = new Map(program.functions.map((item) => [item.name, item]));
  const factories = new Set();
  for (const fn of program.functions) {
    const last = fn.body.statements.at(-1);
    if (
      last?.kind === 'Return' &&
      isCallback(
        last.value,
        functions,
        factories,
        storedCallbacks(fn.body, functions, factories)
      )
    ) {
      factories.add(fn.name);
    }
  }
  const receivers = methodReceivers(program, functions, factories);
  if (!factories.size && ![...receivers.values()].some((ids) => ids.size)) {
    return program;
  }
  const suffix = id === 'ruby' ? '.call' : '.invoke';
  return rewrite(program, (part) => {
    if (part.kind === 'Function') {
      part.body = raiseInvocations(
        part.body,
        suffix,
        receivers.get(part.name),
        factories
      );
    } else if (part.kind === 'Program') {
      part.main = raiseInvocations(
        part.main,
        suffix,
        receivers.get(''),
        factories
      );
    }
    return part;
  });
}

// A Java anonymous class can stand for a function reference only when
// invoke forwards every parameter exactly once, in declaration order.
function javaCallbackType(parser) {
  parser.expect('Callable');
  parser.expect('$');
  const index = parser.next();
  if (index.type !== 'number' || !/^\d+$/u.test(index.value)) {
    throw new SyntaxError('Expected a callback interface number', index.line);
  }
  return `source:Callable $ ${index.value}`;
}

function javaSignature(parser) {
  const returns = sourceType(parser.expectName());
  parser.expect('invoke');
  const params = parser.parameterList();
  const names = params.map(({ name: id }) => id);
  const types = params.map(({ type }) => type);
  const scalar = (type) =>
    ['integer', 'real', 'boolean', 'text'].includes(type);
  if (
    new Set(names).size !== names.length ||
    (returns !== 'nothing' && !scalar(returns)) ||
    !types.every(scalar)
  ) {
    throw new SyntaxError('Unsupported callback signature', parser.peek().line);
  }
  return { signature: functionType(types, returns), names, returns };
}

export function javaInterface(parser) {
  if (
    parser.syntax.id !== 'java' ||
    !parser.classDepth ||
    !parser.is('private') ||
    !parser.is('interface', 1) ||
    !parser.is('Callable', 2) ||
    !parser.is('$', 3)
  ) {
    return undefined;
  }
  parser.position += 2;
  const type = javaCallbackType(parser);
  parser.expect('{');
  const { signature } = javaSignature(parser);
  parser.expect(';');
  parser.expect('}');
  return node('JavaCallbackInterface', { type, signature });
}

function javaReference(parser) {
  if (
    !parser.classDepth ||
    !parser.is('new') ||
    !parser.is('Callable', 1) ||
    !parser.is('$', 2)
  ) {
    return undefined;
  }
  parser.next();
  const type = javaCallbackType(parser);
  parser.expect('(');
  parser.expect(')');
  parser.expect('{');
  parser.expect('public');
  const { signature, names, returns } = javaSignature(parser);
  parser.expect('{');
  if (returns !== 'nothing') {
    parser.expect('return');
  }
  const owner = parser.expectName();
  parser.expect('.');
  const target = parser.expectName();
  parser.expect('(');
  for (const [i, id] of names.entries()) {
    if (i) {
      parser.expect(',');
    }
    parser.expect(id);
  }
  parser.expect(')');
  parser.expect(';');
  parser.expect('}');
  parser.expect('}');
  return node('JavaCallback', { name: target, type, signature, owner });
}

function methodSignature(item) {
  return (
    item &&
    functionType(
      item.parameters.map(({ type }) => type),
      item.returnType
    )
  );
}

function checkJavaArguments(item, methods, interfaces, owner, line) {
  const params = methods.get(item.callee)?.parameters;
  item.arguments.forEach((value, i) => {
    if (value.kind !== 'JavaCallback') {
      return;
    }
    if (
      value.owner !== owner ||
      value.type !== params?.[i]?.type ||
      interfaces.get(value.type) !== value.signature ||
      methodSignature(methods.get(value.name)) !== value.signature
    ) {
      throw new SyntaxError('Mismatched Java callback', line);
    }
    // Retain the exact node registered by the concrete parser.
    value.kind = 'FunctionReference';
    delete value.type;
    delete value.signature;
    delete value.owner;
  });
}

export function javaClassItems(items, owner, line) {
  const interfaces = new Map();
  const methods = new Map();
  for (const item of items) {
    if (item.kind === 'JavaCallbackInterface') {
      interfaces.set(item.type, item.signature);
    } else if (item.kind === 'Function') {
      methods.set(item.name, item);
    }
  }
  if (!interfaces.size) {
    return checkedItems(items, line);
  }
  const result = items.filter((item) => item.kind !== 'JavaCallbackInterface');
  for (const item of result) {
    walk(item, (part) => {
      if (part.kind === 'Call') {
        checkJavaArguments(part, methods, interfaces, owner, line);
      }
    });
  }
  for (const method of methods.values()) {
    for (const param of method.parameters) {
      if (interfaces.has(param.type)) {
        param.type = interfaces.get(param.type);
      }
    }
  }
  return checkedItems(result, line);
}

function checkedItems(result, line) {
  for (const item of result) {
    walk(item, (part) => {
      if (part.kind === 'JavaCallback') {
        throw new SyntaxError('Expected a Java callback argument', line);
      }
    });
  }
  return result;
}
