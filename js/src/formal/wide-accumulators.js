// An integer assembled from text can exceed a target's 32-bit int even when
// the only literals are the radix and a digit. Widen the accumulator, its
// function result and the bindings receiving it together. Keep scalar indices
// at the width required by the runtime. These are writer hints only.
import { comparisons } from './numbers.js';
import { walk, rewrite } from '../meta/tree.js';

const widths = {
  c: 'long long',
  objc: 'long long',
  cpp: 'long long',
  java: 'long',
  csharp: 'long',
  kotlin: 'Long',
  r: 'numeric',
  crystal: 'Int64',
};
const named = (value, name) => value?.kind === 'Name' && value.name === name;

function multiplied(value, name) {
  const product = value?.operator === 'multiply' ? value : value?.left;
  return (
    product?.operator === 'multiply' &&
    (named(product.left, name) || named(product.right, name))
  );
}

function accumulator(item, inputType) {
  if (
    item.returnType !== 'integer' ||
    !item.parameters?.some((p) => p.type === inputType)
  ) {
    return;
  }
  const last = item.body?.statements?.at(-1);
  if (last?.kind !== 'Return' || last.value?.kind !== 'Name') {
    return;
  }
  const { name } = last.value;
  let seeds = 0,
    updates = 0,
    reads = 0,
    valid = true;
  walk(item.body, (n) => {
    if (named(n, name)) {
      reads++;
    }
    if (n.kind === 'Return' && !named(n.value, name)) {
      valid = false;
    }
    if (n.name !== name) {
      return;
    }
    if (
      n.kind === 'Declaration' &&
      n.type === 'integer' &&
      n.value?.kind === 'Number'
    ) {
      seeds++;
    } else if (n.kind === 'Assignment' && multiplied(n.value, name)) {
      updates++;
    } else if (n.kind !== 'Name') {
      valid = false;
    }
  });
  return valid && seeds === 1 && updates && reads === updates + 1
    ? name
    : undefined;
}

// A wide value must not escape to a narrow parameter or index. Accept only
// direct local bindings used as comparison operands or printed on their own.
function callers(program, callee) {
  const names = new Set();
  for (const n of program.main?.statements ?? []) {
    if (n.kind === 'Declaration' && n.value?.callee === callee && !n.mutable) {
      names.add(n.name);
    }
  }
  if (!names.size) {
    return;
  }
  let calls = 0,
    uses = 0,
    permitted = 0,
    declarations = 0;
  walk(program, (n) => {
    if (n.callee === callee) {
      calls++;
    }
  });
  const result = (v) => v?.kind === 'Name' && names.has(v.name);
  walk(program.main, (n) => {
    if (n.kind === 'Declaration' && names.has(n.name)) {
      declarations++;
    }
    if (result(n)) {
      uses++;
    }
    if (n.kind === 'Print' && result(n.value)) {
      permitted++;
    }
    if (n.kind === 'Binary' && comparisons.has(n.operator)) {
      if (result(n.left)) {
        permitted++;
      }
      if (result(n.right)) {
        permitted++;
      }
    }
  });
  if (calls === names.size && declarations === calls && uses === permitted) {
    return names;
  }
}

function mark(body, names) {
  return rewrite(body, (n) =>
    ['Declaration', 'Name'].includes(n.kind) && names.has(n.name)
      ? { ...n, wideAccumulator: true }
      : n
  );
}

// A loop can feed a scaled term back through a temporary, as in
// next = b * current + previous, previous = current, current = next.
// Track the original product until its temporary is overwritten.
function scaledFeedback(body) {
  const sums = new Map();
  for (const { kind, name, value } of body?.statements ?? []) {
    if (!['Declaration', 'Assignment'].includes(kind)) {
      continue;
    }
    const sum = value?.kind === 'Name' ? sums.get(value.name) : value;
    sums.delete(name);
    if (
      sum?.type !== 'integer' ||
      !['add', 'subtract'].includes(sum.operator)
    ) {
      continue;
    }
    if (
      kind === 'Assignment' &&
      [sum.left, sum.right].some(
        (term) => term.operator === 'multiply' && multiplied(term, name)
      )
    ) {
      return true;
    }
    sums.set(name, sum);
  }
  return false;
}

function arrayFeedback({ name, value }) {
  const terms = [value.left, value.right];
  const readsArray = (term) => term.kind === 'Index' && named(term.array, name);
  // Two earlier terms of the same array can grow like Fibonacci numbers.
  if (value.operator === 'add' && terms.every(readsArray)) {
    return true;
  }
  // A convolution can accumulate many small products before any carry.
  return (
    terms.some(readsArray) && terms.some((term) => term.operator === 'multiply')
  );
}

// A local positional fold can exceed int without a large literal or
// return value. Text parsers have their own caller and index analysis.
function localFold(program) {
  let found = false;
  function detect(item) {
    if (['CountingLoop', 'While', 'ForEach'].includes(item.kind)) {
      found ||= scaledFeedback(item.body);
    }
    if (
      !['Assignment', 'IndexAssignment'].includes(item.kind) ||
      item.value?.type !== 'integer' ||
      !['add', 'subtract'].includes(item.value.operator)
    ) {
      return;
    }
    const { left, right } = item.value;
    if (item.kind === 'IndexAssignment') {
      found ||= arrayFeedback(item);
      return;
    }
    // Doubling by self-addition grows just as fast as multiplying by two.
    found ||=
      item.value.operator === 'add' &&
      named(left, item.name) &&
      named(right, item.name);
    found ||= [left, right].some(
      (product) =>
        product.operator === 'multiply' &&
        multiplied(product, item.name) &&
        [product.left, product.right].some(
          (factor) => factor.kind === 'Number' && Math.abs(factor.value) >= 2
        )
    );
  }
  if (program.main) {
    walk(program.main, detect);
  }
  for (const fn of program.functions ?? []) {
    if (fn.body && !accumulator(fn, 'text')) {
      walk(fn.body, detect);
    }
  }
  return found;
}

// Count both branches of a product. Stop at 31 factors because even
// 2**31 exceeds signed int, and a long chain should cost linear time.
function factors(item, limit = 31) {
  if (limit <= 1 || item.operator !== 'multiply' || item.type !== 'integer') {
    return 1;
  }
  const left = factors(item.left, limit - 1);
  return left + factors(item.right, limit - left);
}

// A wide parameter also needs wide callers, intermediate products and helper
// results. Select a consistent scalar width for the C translation unit.
export function scalarSyntax(program, syntax) {
  if (
    ['java', 'csharp', 'kotlin', 'crystal'].includes(syntax.id) ||
    (syntax.id === 'cpp' && !syntax.version)
  ) {
    return nativeSyntax(program, syntax);
  }
  if (!['c', 'objc', 'r'].includes(syntax.id)) {
    return syntax;
  }
  let magnitude = 0;
  let degree = 1;
  let scales = false;
  walk(program, (item) => {
    if (['FileSize', 'ParseIntegerRadix'].includes(item.kind)) {
      magnitude = Infinity;
    } else if (item.kind === 'Number' && item.type !== 'real') {
      magnitude = Math.max(magnitude, Math.abs(item.value));
    }
    // Successive place values can outgrow the largest literal by many orders.
    const value = item.value;
    if (
      item.kind === 'Assignment' &&
      value?.operator === 'multiply' &&
      value.type === 'integer' &&
      multiplied(value, item.name)
    ) {
      const factor = named(value.left, item.name) ? value.right : value.left;
      scales ||= factor.kind === 'Number' && Math.abs(factor.value) >= 2;
    }
    degree = Math.max(degree, factors(item));
    scales ||= productRemainder(item);
    scales ||= rProductArgument(item, syntax.id);
  });
  // Each digit can be tiny even when their positional value exceeds int.
  const arrayFold = program.functions?.some((fn) => accumulator(fn, 'array'));
  const wide =
    scales ||
    arrayFold ||
    localFold(program) ||
    magnitude ** degree > 2147483647;
  // R evaluates unsuffixed numbers as doubles. Keep positional folds
  // out of 32-bit arithmetic even when all individual digits are small.
  if (syntax.id === 'r') {
    return wide ? { ...syntax, numberSuffix: undefined } : syntax;
  }
  return wide
    ? {
        ...syntax,
        numberSuffix: 'LL',
        types: { ...syntax.types, integer: widths.c },
      }
    : syntax;
}

export const wideArgument = (syntax, part) =>
  ['c', 'objc'].includes(syntax.id) &&
  syntax.numberSuffix === 'LL' &&
  part.type === 'integer';

// Array lengths can still have type int. Convert them for %lld.
export const variadicValue = (syntax, part, value) =>
  wideArgument(syntax, part) ? `(long long) (${value})` : value;

// Removing a cast on a real value would lose the truncation.
export function checkCasts(program, id) {
  return rewrite(program, (item) => {
    if (
      id === 'java' &&
      item.kind === 'Call' &&
      item.callee === 'int' &&
      item.arguments.length === 1 &&
      boundedRemainder(item.arguments[0])
    ) {
      return item.arguments[0];
    }
    if (id === 'java' || id === 'kotlin') {
      return indexConversion(item, false);
    }
    if (!item.cWideCast) {
      return item;
    }
    if (item.type !== 'integer') {
      throw new TypeError('A long long cast needs an integer operand');
    }
    const value = { ...item };
    delete value.cWideCast;
    return value;
  });
}

export function widen(program, syntax) {
  const { id } = syntax;
  if (id === 'kotlin' && syntax.numberSuffix === 'L') {
    // Only JVM array sizes and indices are Int. Text helpers accept a Long.
    return rewrite(program, (item) =>
      ['Index', 'IndexAssignment', 'NewArray'].includes(item.kind)
        ? indexConversion(item, true)
        : item
    );
  }
  if (['crystal', 'csharp'].includes(id) && syntax.numberSuffix) {
    return program;
  }
  if (id === 'java' && syntax.types.integer === 'long') {
    return rewrite(program, (item) =>
      indexConversion(item, true, syntax.version)
    );
  }
  if (id === 'cpp' && syntax.types.integer === 'std::int64_t') {
    return program;
  }
  const wideType = widths[id];
  if (!wideType) {
    return program;
  }
  const results = new Set();
  const functions = program.functions.map((item) => {
    const local = accumulator(item, 'text');
    const bindings = local && callers(program, item.name);
    if (!bindings) {
      return item;
    }
    for (const name of bindings) {
      results.add(name);
    }
    return {
      ...item,
      wideAccumulator: true,
      body: mark(item.body, new Set([local])),
    };
  });
  if (!results.size) {
    return program;
  }
  return { ...program, functions, main: mark(program.main, results) };
}

export function typeName(id, statement) {
  return statement.wideAccumulator ? widths[id] : undefined;
}

export function declaration(id, statement, initial) {
  const type = typeName(id, statement);
  if (!type) {
    return;
  }
  const { name, mutable } = statement;
  if (id === 'crystal') {
    // The method's result and its callers infer their width from the seed.
    return statement.value?.kind === 'Number'
      ? `${name} = ${initial}_i64`
      : undefined;
  }
  if (id === 'r') {
    // A numeric seed keeps subsequent products out of R's 32-bit integer arithmetic.
    return `${name} <- ${initial.replace(/L$/u, '')}`;
  }
  if (id === 'kotlin') {
    return `${mutable ? 'var' : 'val'} ${name}: Long = ${initial}`;
  }
  return `${type} ${name} = ${initial};`;
}

// Both factors fit int, but their product may need 64 bits before the
// comparison or remainder. Only widen when the final result still fits.
const positiveInt = (n) =>
  n?.kind === 'Number' &&
  n.type === 'integer' &&
  n.value > 0 &&
  n.value <= 2147483647;
function scaled(n) {
  return (
    n?.operator === 'multiply' &&
    n.left.kind === 'Name' &&
    n.left.type === 'integer' &&
    positiveInt(n.right)
  );
}

function boundedRemainder(n) {
  return n?.operator === 'remainder' && scaled(n.left) && positiveInt(n.right);
}

// Reduction happens after multiplication. A small remainder gives no upper
// bound on a product of computed operands, even with small input literals.
function computedProduct(value) {
  return (
    value?.operator === 'multiply' &&
    value.type === 'integer' &&
    (value.left.kind !== 'Number' || value.right.kind !== 'Number')
  );
}

// R lowers truncating division and remainder to calls before this
// analysis. Products have to fit before the callee can reduce them.
function rProductArgument(item, id) {
  return (
    id === 'r' && item.kind === 'Call' && item.arguments.some(computedProduct)
  );
}

function productRemainder(n) {
  return (
    (n.operator === 'remainder' || n.operator === 'modulo') &&
    computedProduct(n.left)
  );
}

export function operation(syntax, expression, left, operator, right) {
  const { id } = syntax;
  if (!syntax.numberSuffix && (id === 'java' || id === 'cpp')) {
    const suffix = id === 'java' ? 'L' : 'LL';
    if (boundedRemainder(expression)) {
      const result = `${left}${suffix} % ${right}`;
      return id === 'java' ? `(int) (${result})` : result;
    }
    if (comparisons.has(expression.operator)) {
      return `${left}${scaled(expression.left) ? suffix : ''} ${operator} ${right}${scaled(expression.right) ? suffix : ''}`;
    }
  }
  return `${left} ${operator} ${right}`;
}

function scaledAssignment(n) {
  if (
    n.kind === 'Assignment' &&
    n.value?.operator === 'multiply' &&
    multiplied(n.value, n.name)
  ) {
    const factor = named(n.value.left, n.name) ? n.value.right : n.value.left;
    return positiveInt(factor) && factor.value >= 2;
  }
  return false;
}

// Program-wide arithmetic must use the same integer width at call boundaries,
// including synthesized division helpers. Small bounded products can use
// operation() instead, leaving the rest of the program at native int width.
function nativeSyntax(program, syntax) {
  // Only these writers promote individual products in operation().
  const localProducts = ['java', 'cpp'].includes(syntax.id);
  let magnitude = 0,
    degree = 1,
    products = 0,
    bounded = 0,
    scale = false;
  walk(program, (n) => {
    if (['FileSize', 'ParseIntegerRadix'].includes(n.kind)) {
      magnitude = Infinity;
    } else if (n.kind === 'Number' && n.type !== 'real') {
      magnitude = Math.max(magnitude, Math.abs(n.value));
    }
    if (n.operator === 'multiply' && n.type === 'integer') {
      products++;
      degree = Math.max(degree, factors(n));
    }
    if (boundedRemainder(n)) {
      bounded += Number(localProducts);
    } else {
      scale ||= productRemainder(n);
    }
    if (localProducts && comparisons.has(n.operator)) {
      bounded += Number(scaled(n.left)) + Number(scaled(n.right));
    }
    scale ||= scaledAssignment(n);
  });
  if (
    !scale &&
    magnitude <= 2147483647 &&
    (products <= bounded || magnitude ** degree <= 2147483647) &&
    !program.functions.some((f) => accumulator(f, 'array')) &&
    !localFold(program)
  ) {
    return syntax;
  }
  if (syntax.id === 'crystal') {
    return { ...syntax, numberSuffix: '_i64' };
  }
  const cpp = syntax.id === 'cpp';
  return {
    ...syntax,
    numberSuffix: cpp ? 'LL' : 'L',
    types: {
      ...syntax.types,
      integer: cpp ? 'std::int64_t' : widths[syntax.id],
    },
  };
}

function unaryArgument(value, callee) {
  return value?.kind === 'Call' &&
    value.callee === callee &&
    value.arguments.length === 1
    ? value.arguments[0]
    : undefined;
}

export function javaIndexOperand(value) {
  const decimal = unaryArgument(value, 'Integer.parseInt');
  return (
    unaryArgument(decimal, 'Long.toString') ??
    unaryArgument(value, 'Math.toIntExact')
  );
}

// A Java array is indexed by int even when its elements are long. Check the
// conversion so that oversized positions cannot wrap to an unrelated slot.
function indexConversion(item, writing, version) {
  const convert = (value) => {
    if (writing) {
      // Java 1.4 has no Math.toIntExact. Parsing the signed decimal
      // representation rejects values outside the range of an int.
      if (version === '1.4' || version === '5') {
        return {
          kind: 'Call',
          callee: 'Integer.parseInt',
          arguments: [
            {
              kind: 'Call',
              callee: 'Long.toString',
              arguments: [value],
              type: 'text',
            },
          ],
          type: 'integer',
        };
      }
      return {
        kind: 'Call',
        callee: 'Math.toIntExact',
        arguments: [value],
        type: 'integer',
      };
    }
    const arg = javaIndexOperand(value);
    return arg?.type === 'integer' ? arg : value;
  };
  if (item.kind === 'Index' || item.kind === 'IndexAssignment') {
    return { ...item, index: convert(item.index) };
  }
  if (item.kind === 'NewArray') {
    return { ...item, length: convert(item.length) };
  }
  if (
    item.kind === 'TextItem' ||
    item.kind === 'TextSlice' ||
    (item.kind === 'Call' &&
      item.callee === 'java.util.Arrays.copyOf' &&
      item.arguments.length === 2)
  ) {
    return {
      ...item,
      arguments: [item.arguments[0], ...item.arguments.slice(1).map(convert)],
    };
  }
  return item;
}
