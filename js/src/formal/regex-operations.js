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
      captures.delete(item.name);
      if (item.mutable === false && item.value?.kind === 'RegexLiteral') {
        captures.set(item.name, { constant: true, literal: item.value });
      }
    }
  }
  for (const item of items) {
    resolve(item, item.kind === 'Function' ? captures : bindings, elixir);
    if (item.kind === 'Declaration' || item.kind === 'Assignment') {
      if (item.value?.kind === 'RegexLiteral') {
        bindings.set(item.name, {
          literal: item.value,
          local: true,
          constant: item.mutable === false,
        });
      } else {
        bindings.delete(item.name);
      }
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

function checkMember(item, bindings) {
  if (item.kind === 'Method') {
    if (item.receiver?.kind === 'RegexLiteral') {
      unsupportedRegex(item, item.receiver, `property .${item.name} on`);
    }
    return;
  }
  const call = item.kind === 'Call';
  const member = call ? item.callee : item.name;
  const dot = member.indexOf('.');
  if (dot < 0) {
    return;
  }
  const receiver =
    dot === 0 && call
      ? item.arguments[0]
      : bindings.get(member.slice(0, dot))?.literal;
  if (receiver?.kind === 'RegexLiteral') {
    const operation = call ? 'call' : 'property';
    unsupportedRegex(item, receiver, `${operation} ${member} on`);
  }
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
  if (['Call', 'Name', 'Method'].includes(item.kind)) {
    checkMember(item, bindings);
  }
  // Only a test receiver and a direct literal binding have portable forms.
  const permitted = item.kind === 'RegexTest' ? item.arguments[0] : undefined;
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
      constant: item.mutable === false && (bound?.constant ?? true),
    });
  } else {
    bindings.delete(item.name);
  }
}

function checkStatements(items, bindings, context) {
  for (const item of items) {
    const binds = item.kind === 'Declaration' || item.kind === 'Assignment';
    if (!binds || item.value?.kind !== 'RegexLiteral') {
      checkUses(item, bindings, context);
    }
    if (binds) {
      bindReceiver(item, bindings);
    }
  }
}

export function checkRegexCalls(program, target) {
  const globals = new Map();
  const context = { nativeValues: target === 'elixir', inlined: new Set() };
  checkStatements(program.main.statements, globals, context);
  // Only Elixir places these native values inside main/0. Copy the function
  // tree so rewriting a captured reference cannot affect another target.
  let { functions } = program;
  if (context.nativeValues && globals.size) {
    for (const binding of globals.values()) {
      binding.capture = true;
    }
    functions = rewrite(functions, (item) => item);
  }
  for (const fn of functions) {
    checkUses(fn, globals, context);
  }
  return { functions, inlined: context.inlined };
}
