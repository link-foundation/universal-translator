// Match calls are resolved against lexical bindings, never just the spelling
// of a method. The stateless subset can be copied into a function when its
// original binding lives outside that function (e.g. in Elixir's main/0).
import { name, node, rewrite } from '../meta/tree.js';
import { SyntaxError } from '../translation/source-syntax.js';
import { inheritOrigin, sourceOrigin } from '../translation/source-origins.js';
import { parseRegexPattern } from '../meta/regex-pattern.js';

export function regexLiteral(token) {
  try {
    const { javascript } = parseRegexPattern(token.value);
    return node('RegexLiteral', { value: javascript });
  } catch (error) {
    throw new SyntaxError(error.message, token.line);
  }
}

function matchArguments(call, bindings, elixir) {
  const { callee, arguments: args } = call;
  if (elixir) {
    return callee === 'Regex.match?' && args.length === 2 ? args : undefined;
  }
  if (
    callee === '.test' &&
    args[0]?.kind === 'RegexLiteral' &&
    args.length === 2
  ) {
    return args;
  }
  if (callee.endsWith('.test') && args.length === 1) {
    const target = callee.slice(0, -5);
    const pattern = bindings.get(target);
    if (pattern) {
      const receiver = pattern.local
        ? name(target)
        : inheritOrigin({ ...pattern.literal }, pattern.literal);
      return [receiver, args[0]];
    }
  }
  return undefined;
}

function resolve(item, bindings, elixir) {
  if (['Function', 'Lambda', 'BlockLambda'].includes(item.kind)) {
    const outer = new Map();
    for (const [key, pattern] of bindings) {
      if (pattern.constant) {
        outer.set(key, { ...pattern, local: false });
      }
    }
    for (const parameter of item.parameters) {
      outer.delete(parameter.name ?? parameter);
    }
    resolve(item.body, outer, elixir);
    return;
  }
  if (item.kind === 'Block') {
    resolveStatements(item.statements, new Map(bindings), elixir);
    return;
  }
  visitChildren(item, (child) => resolve(child, bindings, elixir));
  if (item.kind === 'Call') {
    const args = matchArguments(item, bindings, elixir);
    if (args) {
      item.kind = 'RegexTest';
      item.arguments = args;
      delete item.callee;
    }
  }
}

function visitChildren(item, visit) {
  for (const child of Object.values(item)) {
    if (Array.isArray(child)) {
      for (const part of child) {
        if (part?.kind) {
          visit(part);
        }
      }
    } else if (child?.kind) {
      visit(child);
    }
  }
}

function resolveStatements(items, bindings, elixir) {
  // A function can close over a constant declared later in its block.
  // Only closures see these declarations before their initializers run.
  const captures = new Map(bindings);
  for (const item of items) {
    if (item.kind === 'Declaration') {
      bindReceiver(item, captures);
    }
  }
  for (const item of items) {
    resolve(item, item.kind === 'Function' ? captures : bindings, elixir);
    if (item.kind === 'Declaration' || item.kind === 'Assignment') {
      bindReceiver(item, bindings);
    }
  }
}

export function resolveRegexTests(tree, language, tokens) {
  if (tokens.some((token) => token.type === 'regex')) {
    resolveStatements(tree.items, new Map(), language === 'elixir');
  }
}

export function emitRegex(writer, expression) {
  const { id } = writer;
  if (!['javascript', 'typescript', 'elixir'].includes(id)) {
    throw new Error(`Unsupported regex in ${id}`);
  }
  if (expression.kind === 'RegexLiteral') {
    const pattern = parseRegexPattern(expression.value);
    // Every supported atom is ASCII, so omitting u on ES5 does not
    // change a boolean test even for a non-BMP subject.
    if (id === 'javascript' && writer.syntax.version === 'es5') {
      return pattern.javascript.replace(/u$/u, '');
    }
    return id === 'elixir' ? pattern.elixir : pattern.javascript;
  }
  const [pattern, subject] = expression.arguments.map((a) =>
    writer.expression(a)
  );
  return id === 'elixir'
    ? `Regex.match?(${pattern}, ${subject})`
    : `${pattern}.test(${subject})`;
}

// The reader has resolved the supported calls to RegexTest. A remaining
// member on a regex must not survive erasure of its original binding.
function unsupportedRegex(item, literal, context) {
  const message = `Unsupported regex ${context} ${literal.value}`;
  const line = sourceOrigin(item)?.lines[0] ?? sourceOrigin(literal)?.lines[0];
  if (line === undefined) {
    throw new Error(message);
  }
  throw new SyntaxError(message, line + 1);
}

function knownPattern(value, bindings) {
  if (value?.kind === 'RegexLiteral') {
    return value;
  }
  return value?.kind === 'Name' ? bindings.get(value.name)?.literal : undefined;
}

function checkMember(item, bindings) {
  if (['Method', 'Index'].includes(item.kind)) {
    const literal = knownPattern(item.receiver ?? item.array, bindings);
    if (literal) {
      const property =
        item.kind === 'Index' ? 'computed property' : `property .${item.name}`;
      unsupportedRegex(item, literal, `${property} on`);
    }
    return;
  }
  const call = item.kind === 'Call';
  const member = call ? item.callee : item.name;
  const dot = member.indexOf('.');
  if (dot < 0 && !call) {
    return;
  }
  const receiver =
    dot === 0 && call
      ? item.arguments[0]
      : bindings.get(dot < 0 ? member : member.slice(0, dot))?.literal;
  if (receiver?.kind === 'RegexLiteral') {
    const operation = call ? 'call' : 'property';
    unsupportedRegex(item, receiver, `${operation} ${member} on`);
  }
}

// Native regex values keep their aliases. Portable predicates can replace
// an immutable alias with its literal only when it is the test receiver.
function testReceiver(item, bindings, context) {
  if (item.kind !== 'RegexTest') {
    return undefined;
  }
  const [receiver, subject] = item.arguments;
  // JS test() stringifies non-text operands. Neither Regex.match? nor
  // the portable character predicate performs that conversion.
  const pattern = knownPattern(receiver, bindings);
  if (
    pattern &&
    ([
      'integer',
      'real',
      'boolean',
      'array',
      'array<text>',
      'array<real>',
    ].includes(subject?.type) ||
      knownPattern(subject, bindings))
  ) {
    unsupportedRegex(item, pattern, 'test with non-text subject on');
  }
  const binding = receiver.kind === 'Name' && bindings.get(receiver.name);
  if (!context.nativeValues && binding?.alias && binding.constant) {
    item.arguments[0] = inheritOrigin({ ...binding.literal }, receiver);
  }
  return item.arguments[0];
}

function checkUses(item, bindings, context) {
  const binding = item.kind === 'Name' && bindings.get(item.name);
  if (binding?.capture) {
    if (!binding.constant) {
      unsupportedRegex(item, binding.literal, 'capture of');
    }
    context.inlined.add(item.name);
    item.kind = 'RegexLiteral';
    item.value = binding.literal.value;
    delete item.name;
    delete item.type;
    return;
  }
  if (!context.nativeValues) {
    const literal = binding?.literal ?? item;
    if (literal.kind === 'RegexLiteral') {
      unsupportedRegex(item, literal, 'value');
    }
  }
  if (item.kind === 'Block') {
    checkStatements(item.statements, new Map(bindings), context);
    return;
  }
  if (['Function', 'Lambda', 'BlockLambda'].includes(item.kind)) {
    const local = new Map(bindings);
    for (const parameter of item.parameters) {
      local.delete(parameter.name ?? parameter);
    }
    checkUses(item.body, local, context);
    return;
  }
  if (['Call', 'Name', 'Method', 'Index'].includes(item.kind)) {
    checkMember(item, bindings);
  }
  const permitted = testReceiver(item, bindings, context);
  visitChildren(item, (child) => {
    if (child !== permitted) {
      checkUses(child, bindings, context);
    }
  });
}

function bindReceiver(item, bindings) {
  const value = item.value;
  const bound = value?.kind === 'Name' ? bindings.get(value.name) : undefined;
  const literal = bound?.literal ?? value;
  if (literal?.kind === 'RegexLiteral') {
    bindings.set(item.name, {
      literal,
      local: true,
      alias: Boolean(bound),
      constant: item.mutable === false && (bound?.constant ?? true),
    });
  } else {
    bindings.delete(item.name);
  }
}

function checkStatements(items, bindings, context) {
  let kept = 0;
  for (const item of items) {
    // Other targets represent a stateless regex as a predicate. Fold only
    // immutable aliases and keep checking all uses at their original sites.
    if (
      !context.nativeValues &&
      item.kind === 'Declaration' &&
      item.mutable === false &&
      item.value?.kind === 'Name' &&
      bindings.get(item.value.name)?.constant
    ) {
      bindReceiver(item, bindings);
      continue;
    }
    const binds = item.kind === 'Declaration' || item.kind === 'Assignment';
    if (!binds || item.value?.kind !== 'RegexLiteral') {
      checkUses(item, bindings, context);
    }
    if (binds) {
      bindReceiver(item, bindings);
    }
    items[kept++] = item;
  }
  items.length = kept;
}

export function checkRegexCalls(program, target) {
  // A saved Meta tree may be specialized for several different targets.
  const copy = rewrite(program, (item) => item);
  const globals = new Map();
  const context = { nativeValues: target === 'elixir', inlined: new Set() };
  checkStatements(copy.main.statements, globals, context);
  // Only Elixir places these native values inside main/0.
  if (context.nativeValues && globals.size) {
    for (const binding of globals.values()) {
      binding.capture = true;
    }
  }
  for (const fn of copy.functions) {
    checkUses(fn, globals, context);
  }
  return { checked: copy, inlined: context.inlined };
}
