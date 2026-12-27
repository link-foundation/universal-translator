// Match calls are resolved against lexical bindings, never just the spelling
// of a method. The stateless subset can be copied into a function when its
// original binding lives outside that function (e.g. in Elixir's main/0).
import { name, node } from '../meta/tree.js';
import { SyntaxError } from '../translation/source-syntax.js';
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
      return [pattern.local ? name(target) : { ...pattern.literal }, args[0]];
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
  resolveChildren(item, bindings, elixir);
  if (item.kind === 'Call') {
    const args = matchArguments(item, bindings, elixir);
    if (args) {
      item.kind = 'RegexTest';
      item.arguments = args;
      delete item.callee;
    }
  }
}

function resolveChildren(item, bindings, elixir) {
  for (const child of Object.values(item)) {
    if (Array.isArray(child)) {
      for (const part of child) {
        if (part?.kind) {
          resolve(part, bindings, elixir);
        }
      }
    } else if (child?.kind) {
      resolve(child, bindings, elixir);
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
