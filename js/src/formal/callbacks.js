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

// R forces lazy arguments in declaration order. Recognize only the full
// eager-evaluation prologue. Perl binds arguments in the first statement.
export function bodyParameters(body, parameters, language) {
  if (
    language === 'r' &&
    parameters.length &&
    parameters.every(({ name }, i) => {
      const entry = body.statements[i];
      const call = entry?.expression;
      return (
        entry?.kind === 'Evaluate' &&
        call?.kind === 'Call' &&
        call.callee === 'base::force' &&
        call.arguments.length === 1 &&
        call.arguments[0].kind === 'Name' &&
        call.arguments[0].name === name
      );
    })
  ) {
    body.statements.splice(0, parameters.length);
  }
  return body.statements[0]?.kind === 'Parameters'
    ? body.statements.shift().names.map((id) => ({ name: id }))
    : parameters;
}

export function qualifiedCallbackType(parser) {
  switch (parser.syntax.id) {
    case 'groovy':
      return ['groovy', '.', 'lang', '.', 'Closure'].every((part, i) =>
        parser.is(part, i)
      );
    case 'csharp':
      return (
        parser.is('System') &&
        parser.is('.', 1) &&
        (parser.is('Func', 2) || parser.is('Action', 2))
      );
    default:
      return false;
  }
}

function jvmReference(parser, id) {
  if (id === 'kotlin' && parser.is('::') && parser.peek(1).type === 'name') {
    parser.next();
    return node('FunctionReference', { name: parser.next().value });
  }
  if (id === 'scala' && parser.peek().type === 'name' && parser.is('_', 1)) {
    const method = parser.next().value;
    parser.next();
    return node('FunctionReference', { name: method });
  }
  if (
    id === 'groovy' &&
    parser.is('this') &&
    parser.is('.', 1) &&
    parser.is('&', 2) &&
    parser.peek(3).type === 'name'
  ) {
    parser.position += 3;
    return node('FunctionReference', { name: parser.next().value });
  }
  return undefined;
}

export function callbackPrimary(parser) {
  const { id } = parser.syntax;
  if (id === 'd' && parser.accept('delegate')) {
    return dDelegate(parser);
  }
  if (['scala', 'groovy', 'kotlin'].includes(id)) {
    return jvmReference(parser, id);
  }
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
  if (id === 'crystal' && parser.is('->') && parser.peek(1).type === 'name') {
    return crystalReference(parser);
  }
  if (id === 'ruby') {
    return rubyMethod(parser);
  }
  return sigiledInvocation(parser, id);
}

function sigiledInvocation(parser, id) {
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

// A Crystal method reference specializes a method at the argument types
// specified after its name. Resolve it after forward declarations are known.
function crystalReference(parser) {
  const { line } = parser.next();
  const target = parser.expectName();
  const types = [];
  if (parser.accept('(')) {
    do {
      const spelling = parser.expectName();
      types.push(spelling === 'Int64' ? 'integer' : sourceType(spelling));
    } while (parser.accept(','));
    parser.expect(')');
  }
  (parser.crystalReferences ??= []).push({ target, types, line });
  return node('FunctionReference', { name: target });
}

export function bindCrystalReferences(tree, parser) {
  for (const { target, types, line } of parser.crystalReferences ?? []) {
    const methods = tree.items.filter(
      (item) => item.kind === 'Function' && item.name === target
    );
    const params = methods[0]?.parameters;
    if (
      methods.length !== 1 ||
      params.length !== types.length ||
      params.some((p, i) => !types[i] || (p.type && p.type !== types[i]))
    ) {
      throw new SyntaxError('Mismatched Crystal proc target', line);
    }
    params.forEach((p, i) => {
      p.type = types[i];
    });
  }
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
  return rewrite(program, (part) => {
    if (
      part.kind === 'Call' &&
      part.callee === 'call_user_func' &&
      !functions.has(part.callee)
    ) {
      const [target, ...args] = part.arguments;
      if (['Lambda', 'BlockLambda', 'Call', 'Invoke'].includes(target?.kind)) {
        return inheritOrigin(node('Invoke', { target, arguments: args }), part);
      }
    }
    if (
      functions.size &&
      (part.kind === 'Program' || part.kind === 'Function')
    ) {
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
  for (const { name: id, body, parameters } of scopes) {
    const locals = storedCallbacks(body, functions, factories);
    for (const parameter of parameters ?? []) {
      if (parameter.type?.startsWith('function<')) {
        locals.add(parameter.name);
      }
    }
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
    if (
      item.kind !== 'Call' ||
      !(suffix === '.Invoke'
        ? /\.invoke$/iu.test(item.callee)
        : item.callee.endsWith(suffix))
    ) {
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
  if (id === 'matlab' && !program.functions.some((fn) => fn.name === 'feval')) {
    return rewrite(program, (item) => {
      if (
        item.kind === 'Call' &&
        item.callee === 'feval' &&
        item.arguments.length &&
        item.arguments[0].kind !== 'Text'
      ) {
        const [target, ...args] = item.arguments;
        return node('Invoke', { target, arguments: args });
      }
      return item;
    });
  }
  // R uses the same assigned function syntax for named functions and local
  // lambdas. Match a single returned expression to its inline callback form.
  if (id === 'r') {
    return rewrite(program, (item) => {
      if (item.kind === 'Block') {
        for (const fn of item.statements) {
          if (
            fn.kind === 'Function' &&
            fn.body.statements.length === 1 &&
            fn.body.statements[0].kind === 'Return' &&
            fn.body.statements[0].value
          ) {
            fn.arrow = 'expression';
          }
        }
      }
      return item;
    });
  }
  if (id === 'php') {
    return phpCallbacks(program);
  }
  if (!['ruby', 'crystal', 'java', 'vb', 'groovy'].includes(id)) {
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
  const suffix = {
    ruby: '.call',
    crystal: '.call',
    groovy: '.call',
    java: '.invoke',
    vb: '.Invoke',
  }[id];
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
const javaInterfaceName = /^Callable\$\d+$/u;
const javaFactoryName = /^closure\$\d+$/u;

function javaCallbackType(parser) {
  return `source:${parser.expectName()}`;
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
  return { signature: functionType(types, returns), names, returns, params };
}

// A generated factory constructs just one anonymous object. Require each
// capture to be final and check the constructor and invocation signatures.
function javaFactory(parser) {
  parser.position += 2;
  const type = javaCallbackType(parser);
  const id = parser.expectName();
  parser.expect('(');
  const captures = [];
  while (!parser.is(')')) {
    parser.expect('final');
    const captureType = sourceType(parser.expectName());
    const variable = parser.expectName();
    captures.push({ name: variable, type: captureType });
    if (!parser.accept(',')) {
      break;
    }
  }
  parser.expect(')');
  parser.expect('{');
  parser.skipLineEnds();
  parser.expect('return');
  parser.expect('new');
  parser.expect(type.slice('source:'.length));
  parser.expect('(');
  parser.expect(')');
  parser.expect('{');
  parser.skipLineEnds();
  parser.expect('public');
  const { signature, params, returns } = javaSignature(parser);
  const value = parser.lambdaBlock(params, returns);
  parser.skipLineEnds();
  parser.expect('}');
  parser.expect(';');
  parser.skipLineEnds();
  parser.expect('}');
  return node('JavaFactory', { name: id, type, signature, captures, value });
}

export function javaInterface(parser) {
  if (
    parser.syntax.id !== 'java' ||
    !parser.classDepth ||
    !parser.is('private') ||
    !javaInterfaceName.test(parser.peek(2).value)
  ) {
    return undefined;
  }
  if (parser.is('static', 1) && javaFactoryName.test(parser.peek(3).value)) {
    return javaFactory(parser);
  }
  if (!parser.is('interface', 1)) {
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

// A leading dot selects a module function even when a parameter shadows
// its name. Ordinary closures may instead call a local or captured value.
function dDelegate(parser) {
  const line = parser.peek().line;
  const params = parser.parameterList();
  if (!parser.is('{') || !parser.is('.', parser.is('return', 1) ? 2 : 1)) {
    return parser.lambdaBlock(params);
  }
  parser.expect('{');
  const returns = Boolean(parser.accept('return'));
  const names = params.map((p) => p.name);
  const target = forwardingTarget(parser, names);
  (parser.dReferences ??= []).push({ target, params, returns, line });
  return node('FunctionReference', { name: target });
}

export function validateDReferences(tree, parser) {
  for (const { target, params, returns, line } of parser.dReferences ?? []) {
    const fn = tree.items.find(
      (item) => item.kind === 'Function' && item.name === target
    );
    if (
      !fn ||
      (fn.returnType !== 'nothing') !== returns ||
      fn.parameters.length !== params.length ||
      new Set(params.map((p) => p.name)).size !== params.length ||
      params.some((p, i) => !p.type || p.type !== fn.parameters[i].type)
    ) {
      throw new SyntaxError('Mismatched D delegate target', line);
    }
  }
}

function javaReference(parser) {
  if (
    !parser.classDepth ||
    !parser.is('new') ||
    (!javaInterfaceName.test(parser.peek(1).value) &&
      !['UtWorker', 'UtWideWorker'].includes(parser.peek(1).value))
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
  const target = forwardingTarget(parser, names);
  parser.expect('}');
  return node('JavaCallback', { name: target, type, signature, owner });
}

function forwardingTarget(parser, names) {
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
  return target;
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

function javaCaptures(factory, scope, line) {
  const { value, captures } = factory;
  const used = new Set();
  walk(value.body, (part) => {
    if (part.kind === 'Name') {
      used.add(part.name);
    } else if (part.kind === 'Call' && part.callee.endsWith('.invoke')) {
      used.add(part.callee.slice(0, -'.invoke'.length));
    }
  });
  for (const id of value.parameters) {
    used.delete(id);
  }
  for (const capture of captures) {
    if (
      !used.delete(capture.name) ||
      scope.get(capture.name) !== capture.type
    ) {
      throw new SyntaxError('Mismatched Java capture', line);
    }
  }
  if (used.size) {
    throw new SyntaxError('Missing Java capture', line);
  }
}

function javaValue(value, type, context) {
  const { owner, methods, interfaces, factories, line, scope } = context;
  if (value?.kind === 'Call' && factories.has(value.callee)) {
    const factory = factories.get(value.callee);
    if (
      type !== factory.type ||
      interfaces.get(type) !== factory.signature ||
      factory.captures.length !== value.arguments.length ||
      factory.captures.some(
        (p, i) =>
          value.arguments[i].kind !== 'Name' ||
          value.arguments[i].name !== p.name
      )
    ) {
      throw new SyntaxError('Mismatched Java factory arguments', line);
    }
    javaCaptures(factory, scope, line);
    factories.delete(value.callee);
    delete value.callee;
    delete value.arguments;
    Object.assign(value, factory.value);
  } else if (value?.kind === 'JavaCallback') {
    if (
      value.owner !== owner ||
      value.type !== type ||
      interfaces.get(type) !== value.signature ||
      methodSignature(methods.get(value.name)) !== value.signature
    ) {
      throw new SyntaxError('Mismatched Java callback', line);
    }
    value.kind = 'FunctionReference';
    delete value.type;
    delete value.signature;
    delete value.owner;
  }
}

function javaBody(item, context) {
  const scope = new Map(item.parameters?.map((p) => [p.name, p.type]));
  const env = { ...context, scope };
  walk(item, (part) => {
    if (part.kind === 'Call') {
      const params =
        part.callee === 'CommonLibrary.threadStart' &&
        part.arguments.length === 1 &&
        ['source:UtWorker', 'source:UtWideWorker'].includes(
          part.arguments[0].type
        )
          ? [{ type: part.arguments[0].type }]
          : context.methods.get(part.callee)?.parameters;
      part.arguments.forEach((value, i) =>
        javaValue(value, params?.[i]?.type, env)
      );
    } else if (part.kind === 'Declaration') {
      javaValue(part.value, part.type, env);
      scope.set(part.name, part.type);
    } else if (part.kind === 'Return') {
      javaValue(part.value, item.returnType, env);
    }
  });
}

export function javaClassItems(items, owner, line) {
  const interfaces = new Map();
  const methods = new Map();
  const factories = new Map();
  const result = [];
  for (const item of items) {
    if (item.kind === 'JavaCallbackInterface') {
      interfaces.set(item.type, item.signature);
    } else if (item.kind === 'JavaFactory') {
      if (factories.has(item.name)) {
        throw new SyntaxError('Duplicate Java factory', line);
      }
      factories.set(item.name, item);
    } else {
      result.push(item);
      if (item.kind === 'Function') {
        methods.set(item.name, item);
      }
    }
  }
  for (const worker of ['source:UtWorker', 'source:UtWideWorker']) {
    interfaces.set(worker, functionType([], 'integer'));
  }
  for (const item of result) {
    javaBody(item, { interfaces, methods, factories, owner, line });
  }
  if (factories.size) {
    throw new SyntaxError(
      'Expected a matching Java closure factory call',
      line
    );
  }
  for (const item of result) {
    walk(item, (part) => {
      if (interfaces.has(part.type)) {
        part.type = interfaces.get(part.type);
      }
      if (part.kind === 'Function') {
        for (const param of part.parameters) {
          param.type = interfaces.get(param.type) ?? param.type;
        }
      }
      if (interfaces.has(part.returnType)) {
        part.returnType = interfaces.get(part.returnType);
      }
    });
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
