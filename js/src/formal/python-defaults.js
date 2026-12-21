// Expand omitted arguments at direct calls in a closed Python program.
// Literal scalars have no initialization effects or shared mutable state.
// Supplying them explicitly keeps call order even with skipped parameters.
import { numberType, walk } from '../meta/tree.js';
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

function scalarType(value) {
  if (value.kind === 'Number' && Number.isFinite(value.value)) {
    return numberType(value);
  }
  return { Boolean: 'boolean', Text: 'text' }[value.kind];
}

// The common signature has one type per parameter. Do not silently give
// the declaration and its call sites incompatible literal types.
function incompatible(defaultValue, argument) {
  const type = scalarType(argument);
  return type
    ? type !== scalarType(defaultValue)
    : ['ArrayLiteral', 'Lambda', 'BlockLambda'].includes(argument.kind) ||
        (argument.kind === 'Name' && argument.name === 'None');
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
      (defaultValue
        ? !scalarType(defaultValue) ||
          (parameter.type && parameter.type !== scalarType(defaultValue))
        : optional)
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

// Only a suffix of literal keyword arguments can be freely permuted.
// Ordered calls with effects keep the existing source evaluation order.
function bindKeywords(args, spec) {
  const first = args.findIndex((arg) => arg.kind === 'NamedArgument');
  if (first < 0) {
    return args;
  }
  const keywords = args.slice(first);
  if (
    !keywords.every(
      (arg) => arg.kind === 'NamedArgument' && scalarType(arg.value)
    )
  ) {
    return args;
  }
  const positions = new Map(spec.parameters.map(({ name }, i) => [name, i]));
  const rank = ({ name }) => positions.get(name) ?? -1;
  return [
    ...args.slice(0, first),
    ...keywords.sort((a, b) => rank(a) - rank(b)),
  ];
}

function supply(actuals, spec) {
  const args = bindKeywords(actuals, spec);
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
  if (
    index !== args.length ||
    spec.parameters.some(
      ({ defaultValue }, i) =>
        defaultValue && incompatible(defaultValue, result[i])
    )
  ) {
    reject(spec.line);
  }
  return result;
}

// Visit in place to keep concrete production ranges on original nodes.
function completeCalls(item, specs, owner) {
  if (!item || typeof item !== 'object') {
    return;
  }
  const reference = item.kind === 'Name' ? item.name : item.callee;
  const root =
    typeof reference === 'string' ? reference.split('.', 1)[0] : undefined;
  if (specs.has(root) && (item.kind !== 'Call' || root !== reference)) {
    reject(specs.get(root).line);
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
  let remaining = parser.pythonDefaultCount ?? 0;
  const named = new Set();
  walk(program, (item) => {
    if (
      item.kind === 'Call' &&
      item.arguments.some((arg) => arg.kind === 'NamedArgument')
    ) {
      named.add(item.callee);
    }
  });
  const specs = new Map();
  for (const fn of program.items) {
    if (
      fn.kind !== 'Function' ||
      (!named.has(fn.name) && !fn.parameters.some((p) => p.defaultValue))
    ) {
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
  if (!specs.size) {
    return program;
  }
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
      return this.pythonDefaultCount ||
        (this.syntax.id === 'python' &&
          this.tokens.some(
            (token, i) =>
              token.value === '=' &&
              ['(', ','].includes(this.tokens[i - 2]?.value)
          ))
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
