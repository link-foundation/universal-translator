// Expand omitted arguments at direct calls in a closed Python program.
// Literal scalars have no initialization effects or shared mutable state.
// Supplying them explicitly keeps call order even with skipped parameters.
import { SyntaxError } from './lexer.js';
import { neutralName, reservedWords } from './names.js';

const dynamic = new Set([
  'eval',
  'exec',
  'getattr',
  'globals',
  'locals',
  'vars',
]);

function reject(line) {
  throw new SyntaxError('Unsupported Python default argument binding', line);
}

function scalar(value) {
  return (
    ['Boolean', 'Text'].includes(value.kind) ||
    (value.kind === 'Number' && Number.isFinite(value.value))
  );
}

function signature(fn, line) {
  const keys = new Set();
  let optional = false;
  const parameters = fn.parameters.map((parameter) => {
    const { name, defaultValue } = parameter;
    const key = neutralName(name);
    if (
      !key ||
      keys.has(key) ||
      reservedWords.python.has(name.toLowerCase()) ||
      (defaultValue ? !scalar(defaultValue) : optional)
    ) {
      reject(line);
    }
    keys.add(key);
    optional ||= Boolean(defaultValue);
    delete parameter.defaultValue;
    return { name, defaultValue };
  });
  return { parameters, line, calls: 0, references: 0 };
}

function supply(args, spec) {
  const result = [];
  let named = false;
  let index = 0;
  for (const { name, defaultValue } of spec.parameters) {
    const arg = args[index];
    if (arg?.kind === 'NamedArgument') {
      named = true;
      if (arg.name === name) {
        result.push(arg.value);
        index += 1;
        continue;
      }
    } else if (arg && !named) {
      result.push(arg);
      index += 1;
      continue;
    }
    if (!defaultValue) {
      reject(spec.line);
    }
    result.push({ ...defaultValue });
  }
  if (index !== args.length) {
    reject(spec.line);
  }
  return result;
}

// Visit in place to keep concrete production ranges on original nodes.
function completeCalls(item, specs, owner) {
  if (!item || typeof item !== 'object') {
    return;
  }
  if (item.kind === 'Name' && specs.has(item.name)) {
    reject(specs.get(item.name).line);
  }
  if (item.kind === 'Call' && specs.has(item.callee)) {
    const spec = specs.get(item.callee);
    item.arguments = supply(item.arguments, spec);
    spec.calls += 1;
    spec.external ||= owner !== item.callee;
  }
  for (const child of Object.values(item)) {
    completeCalls(child, specs, item.kind === 'Function' ? item.name : owner);
  }
}

function signatures(parser, program) {
  let remaining = parser.pythonDefaultCount;
  const specs = new Map();
  for (const fn of program.items) {
    if (fn.kind !== 'Function' || !fn.parameters.some((p) => p.defaultValue)) {
      continue;
    }
    const first = parser.tokens.findIndex(
      (t) => t.type === 'name' && t.value === fn.name
    );
    const line = parser.tokens[first]?.line;
    if (
      parser.tokens[first - 1]?.value !== 'def' ||
      fn.annotations?.length ||
      specs.has(fn.name) ||
      reservedWords.python.has(fn.name.toLowerCase()) ||
      ['len', 'range', 'str', 'int', 'bool', 'float'].includes(fn.name)
    ) {
      reject(line);
    }
    remaining -= fn.parameters.filter((p) => p.defaultValue).length;
    specs.set(fn.name, signature(fn, line));
  }
  if (remaining) {
    reject(parser.peek().line);
  }
  return specs;
}

function completePythonDefaults(parser, program) {
  const specs = signatures(parser, program);
  // One definition plus the direct calls must account for every occurrence.
  // This excludes aliases, rebinding, implicit uses and shadowing.
  for (const [index, token] of parser.tokens.entries()) {
    if (token.type === 'name') {
      if (
        dynamic.has(token.value) ||
        (token.value === 'import' && parser.tokens[index + 1]?.value === '*')
      ) {
        reject(token.line);
      }
      const spec = specs.get(token.value);
      if (spec) {
        spec.references += 1;
      }
    }
  }
  completeCalls(program, specs);
  for (const spec of specs.values()) {
    if (!spec.external || spec.calls + 1 !== spec.references) {
      reject(spec.line);
    }
  }
  return program;
}

export const withPythonDefaults = (Base) =>
  class extends Base {
    program() {
      const tree = super.program();
      return this.pythonDefaultCount
        ? completePythonDefaults(this, tree)
        : tree;
    }

    finishParameter(parameter) {
      if (this.syntax.id === 'python' && this.accept('=')) {
        this.pythonDefaultCount = (this.pythonDefaultCount ?? 0) + 1;
        parameter.defaultValue = this.expression();
      }
      return parameter;
    }
  };
