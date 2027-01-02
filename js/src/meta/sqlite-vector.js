// Bounded integer arrays for recursive rows. Resolve array operands before
// delegating to the existing arithmetic, guard and output validators.
import { integerExpression, evaluateInteger } from './sql-integers.js';
import { sqliteWritesUnescaped } from './sql-values.js';
import { block, name, node, number, rewrite, text, walk } from './tree.js';

const call = (item, fn) =>
  item.kind === 'Call' && item.callee.toLowerCase() === fn;
const sqlPath = (expr, fail) => {
  if (
    !call(expr, 'printf') ||
    expr.arguments.length !== 2 ||
    expr.arguments[0].kind !== 'Text' ||
    expr.arguments[0].value !== '$[%d]'
  ) {
    fail('invalid array subscript');
  }
  return expr.arguments[1];
};

function readOperand(item, sql, validated, fail) {
  if (sql && call(item, 'json_array_length') && item.arguments.length === 1) {
    return node('Length', { array: validated(item.arguments[0]) });
  }
  if (sql && call(item, 'json_extract') && item.arguments.length === 2) {
    return node('Index', {
      array: validated(item.arguments[0]),
      index: validated(sqlPath(item.arguments[1], fail)),
    });
  }
  if (!sql && ['Length', 'Index'].includes(item.kind)) {
    const array = validated(item.array);
    return item.kind === 'Length'
      ? node('Length', { array })
      : node('Index', { array, index: validated(item.index) });
  }
}

// A reserved identifier holds each read's place while validating the
// surrounding operators. Validate inner indices before their consumers.
export function vectorTerm(expr, scope, fail, sql, parse = integerExpression) {
  let has = false;
  walk(expr, (item) => {
    if (item.kind === 'Name' && item.name.startsWith('@')) {
      fail('invalid vector identifier');
    }
    has ||= sql
      ? call(item, 'json_extract') || call(item, 'json_array_length')
      : ['Length', 'Index'].includes(item.kind);
  });
  if (!has) {
    return parse(expr, scope, fail, sql);
  }
  const operands = [];
  const placeholders = new Map(scope);
  const restore = (tree) =>
    rewrite(tree, (item) =>
      item.kind === 'Name' && item.name.startsWith('@')
        ? operands[Number(item.name.slice(1))]
        : item
    );
  const simplified = rewrite(expr, (item) => {
    const value = readOperand(
      item,
      sql,
      (v) => restore(integerExpression(v, placeholders, fail, sql)),
      fail
    );
    if (!value) {
      return item;
    }
    if (value.array.kind !== 'Name') {
      fail('array operand requires a binding');
    }
    const slot = `@${operands.length}`;
    placeholders.set(slot, slot);
    operands.push(value);
    return name(slot);
  });
  return restore(parse(simplified, placeholders, fail, sql));
}

export const arrayArity = 100;

export function arrayLiteral(elements, scope, fail, sql) {
  if (elements.length > arrayArity) {
    fail('array arity');
  }
  const values = elements.every((item) => item.kind === 'Text')
    ? elements.map((item) => {
        if (!sqliteWritesUnescaped(item.value)) {
          fail('unsafe text in SQLite array');
        }
        return text(item.value);
      })
    : elements.map((item) => vectorTerm(item, scope, fail, sql));
  return node('ArrayLiteral', { elements: values });
}

function fillArguments(expr, fail) {
  function args(item, fn, arity) {
    if (!call(item, fn) || item.arguments.length !== arity) {
      fail('invalid filled array');
    }
    return item.arguments;
  }
  const string = (item, value) => item.kind === 'Text' && item.value === value;
  const trimmed = expr.arguments?.length === 2;
  const [format, value, fill] = args(expr, 'printf', trimmed ? 2 : 3);
  const [body, comma] = trimmed ? args(value, 'rtrim', 2) : [value];
  const [digits, zero, replacement] = args(body, 'replace', 3);
  const [repeated] = args(digits, 'hex', 1);
  const [count] = args(repeated, 'zeroblob', 1);
  const [element, initial] = args(replacement, 'printf', 2);
  if (
    !string(format, trimmed ? '[%s]' : '[%s%d]') ||
    !string(zero, '00') ||
    !string(element, '%d,')
  ) {
    fail('invalid filled array');
  }
  if (trimmed) {
    if (!string(comma, ',')) {
      fail('invalid filled array');
    }
    return [count, initial, initial, true];
  }
  if (
    count.kind !== 'SqlBinary' ||
    count.operator !== 'subtract' ||
    count.right.kind !== 'Number' ||
    count.right.type === 'real' ||
    count.right.value !== 1
  ) {
    fail('invalid filled array');
  }
  return [count.left, fill, initial];
}
export function newVector(expr, scope, fail, sql) {
  const [size, final, initial, trimmed] = sql
    ? fillArguments(expr, fail)
    : [expr.length, expr.fill, expr.fill];
  const length = vectorTerm(size, scope, fail, sql);
  const fill = integerExpression(final, scope, fail, sql);
  if (
    fill.kind !== 'Number' ||
    JSON.stringify(fill) !==
      JSON.stringify(integerExpression(initial, scope, fail, sql))
  ) {
    fail('invalid filled array');
  }
  // The untrimmed SQL printf form always appends a final element, even for length zero.
  if (!sql && length.kind === 'Number' && length.value === 0) {
    return node('ArrayLiteral', { elements: [] });
  }
  // Retain the old initializer's lower bound through flow simulation.
  const nonempty = sql ? !trimmed && length.kind !== 'Number' : expr.nonempty;
  return node('NewArray', {
    length,
    fill,
    ...(nonempty && { nonempty: true }),
  });
}
export function vectorUpdate(expr, key, scope, fail, sql) {
  if (sql && call(expr, 'printf')) {
    return newVector(expr, scope, fail, true);
  }
  if (sql && call(expr, 'json_array')) {
    return arrayLiteral(expr.arguments, scope, fail, true);
  }
  if (sql && call(expr, 'json_set') && expr.arguments.length === 3) {
    const [array, path, value] = expr.arguments;
    const target = integerExpression(array, scope, fail, true);
    if (target.kind !== 'Name' || target.name !== key) {
      fail('mismatched array write');
    }
    return node('IndexAssignment', {
      name: key,
      index: vectorTerm(sqlPath(path, fail), scope, fail, true),
      value: vectorTerm(value, scope, fail, true),
    });
  }
  if (!sql && expr.kind === 'IndexAssignment') {
    return node('IndexAssignment', {
      name: key,
      index: vectorTerm(expr.index, scope, fail, false),
      value: vectorTerm(expr.value, scope, fail, false),
    });
  }
  return vectorTerm(expr, scope, fail, sql);
}

export const words = (value) =>
  value?.kind === 'ArrayLiteral' && value.elements[0]?.kind === 'Text';

// An indexed word may be printed directly or inside an interpolation.
// Even unreachable arithmetic must never interpret its width as a number.
function textVectors(steps, fail) {
  const keys = new Set(steps.filter((s) => words(s.value)).map((s) => s.key));
  if (!keys.size) {
    return keys;
  }
  const word = (v) => v.kind === 'Index' && keys.has(v.array.name);
  for (const { key, guard, value } of steps) {
    if (keys.has(key) !== words(value)) {
      fail('mixed SQLite vector types');
    }
    const expr = guard ?? value;
    if (!expr) {
      continue;
    }
    const printable = !guard && (!key || value.kind === 'Interpolation');
    for (const part of expr.parts ?? [expr]) {
      const numeric = printable && word(part) ? part.index : part;
      walk(numeric, (term) => {
        if (word(term)) {
          fail('text element used as integer');
        }
      });
    }
  }
  return keys;
}

// A signed safe integer occupies at most 17 characters plus its comma.
// SQLite stores these vectors as JSON, so charge the decimal spelling.
export const maxIntegerBytes = 18;
const integerBytes = (value) => String(value).length + 1;

export function vectorMemory(steps, values, fail) {
  const arrays = new Set(
    steps
      .filter(({ value }) => ['ArrayLiteral', 'NewArray'].includes(value?.kind))
      .map(({ key }) => key)
  );
  if (!arrays.size) {
    for (const row of steps) {
      walk(row.guard ?? row.value, (item) => {
        if (['Length', 'Index', 'IndexAssignment'].includes(item.kind)) {
          fail('missing array');
        }
      });
    }
    return;
  }
  const data = new Map();
  const strings = textVectors(steps, fail);
  let carried = 0;
  const sizes = new Map();
  let bytes = 0;
  function store(key, vector, size) {
    bytes += size - (sizes.get(key) ?? 0);
    sizes.set(key, size);
    data.set(key, vector);
  }
  for (const row of steps) {
    const writes = ['ArrayLiteral', 'NewArray', 'IndexAssignment'].includes(
      row.value?.kind
    );
    if (arrays.has(row.key) !== writes) {
      fail('mixed scalar and array types');
    }
    let refs = 0;
    walk(row.guard ?? row.value, (item) => {
      if (item.kind === 'Name' && arrays.has(item.name)) {
        refs++;
      }
      if (['Length', 'Index'].includes(item.kind)) {
        if (!arrays.has(item.array.name)) {
          fail('expected array');
        }
        refs--;
      }
    });
    if (refs) {
      fail('array used as integer');
    }
  }
  function offset(key, index) {
    const position = evaluateInteger(index, values, fail);
    if (data.get(key)?.[position] === undefined) {
      fail('array index out of bounds');
    }
    return position;
  }
  // A flow revisits the same expressions on every iteration. Only cache
  // whether substitution is necessary. Indices and elements can both change.
  const reads = new WeakMap();
  function resolve(expr) {
    if (!reads.has(expr)) {
      let indexed = false;
      walk(expr, (item) => {
        indexed ||= item.kind === 'Index' || item.kind === 'Length';
      });
      reads.set(expr, indexed);
    }
    if (!reads.get(expr)) {
      return expr;
    }
    return rewrite(expr, (item) => {
      if (item.kind === 'Index') {
        const key = item.array.name;
        const position = offset(key, item.index);
        return number(data.get(key)[position]);
      }
      if (item.kind === 'Length') {
        const vector = data.get(item.array.name);
        if (!vector) {
          fail('uninitialized array');
        }
        return number(vector.length);
      }
      return item;
    });
  }
  function write(key, value) {
    if (value.kind === 'NewArray') {
      const length = evaluateInteger(resolve(value.length), values, fail);
      if (
        length < (value.length.kind !== 'Number' && !value.nonempty ? 0 : 1) ||
        length > 1024
      ) {
        fail('invalid vector length');
      }
      store(
        key,
        Array(length).fill(value.fill.value),
        length * integerBytes(value.fill.value)
      );
    } else if (words(value)) {
      // Only lengths are needed to check the total recursive row budget.
      const sizes = value.elements.map((v) => v.value.length);
      const sum = (a) => a.reduce((n, size) => n + size, 0);
      carried += sum(sizes) - sum(data.get(key) ?? []);
      store(key, sizes, sizes.length * maxIntegerBytes);
    } else if (value.kind === 'ArrayLiteral') {
      const vector = value.elements.map((v) =>
        evaluateInteger(resolve(v), values, fail)
      );
      store(
        key,
        vector,
        vector.reduce((n, v) => n + integerBytes(v), 0)
      );
    } else {
      const position = offset(key, resolve(value.index));
      const vector = data.get(key);
      const result = evaluateInteger(resolve(value.value), values, fail);
      const delta = integerBytes(result) - integerBytes(vector[position]);
      sizes.set(key, sizes.get(key) + delta);
      bytes += delta;
      vector[position] = result;
    }
  }
  return {
    resolve,
    write,
    arrays,
    bytes: () => bytes,
    strings,
    carried: () => carried,
    textWidth({ array, index }) {
      return (
        data.get(array.name)?.[offset(array.name, resolve(index))] ??
        fail('uninitialized text array')
      );
    },
  };
}

// Stream columns reserve a double underscore for generated text iterators.
const eachIndex = (key, type) =>
  type === 'text' ? `uteach__${key}` : `uteach-${key}`;

export function lowerEach(statements, type = 'integer') {
  if (!statements.some((item) => item.kind === 'ForEach')) {
    return statements;
  }
  return statements.map((item) => {
    if (item.kind !== 'ForEach') {
      return item;
    }
    const { array, variable: key } = item;
    const variable = eachIndex(key, type);
    const first = node('Declaration', {
      type,
      name: key,
      mutable: false,
      value: node('Index', { array, index: name(variable) }),
    });
    return node('CountingLoop', {
      variable,
      start: number(0),
      end: node('Length', { array }),
      body: block([first, ...item.body.statements]),
    });
  });
}
export function liftEach(statements, type = 'integer') {
  return statements.map((item) => {
    if (item.kind !== 'CountingLoop' || item.end.kind !== 'Length') {
      return item;
    }
    const [first, ...rest] = item.body.statements;
    if (
      first?.kind !== 'Declaration' ||
      item.variable !== eachIndex(first.name, type) ||
      first.value.kind !== 'Index' ||
      first.value.index.name !== item.variable ||
      first.value.array.name !== item.end.array.name ||
      item.start.value !== 0
    ) {
      return item;
    }
    return node('ForEach', {
      variable: first.name,
      array: item.end.array,
      body: block(rest),
    });
  });
}
