// Independent Nim syntax for the typed CPython recipes.
const operators = {
  'integer-divide': 'div',
  remainder: 'mod',
  and: 'and',
  or: 'or',
};

function nimType(type) {
  return type.endsWith('[]')
    ? `seq[${nimType(type.slice(0, -2))}]`
    : { int: 'int', double: 'float', boolean: 'bool', String: 'string' }[type];
}

function interpolate(term, value, type) {
  const [key, a] = term;
  if (key === 'text') {
    return a.replaceAll('{', '{{').replaceAll('}', '}}');
  }
  if (key === 'format-text') {
    return interpolate(a.value, value, type);
  }
  if (key === 'join' || (key === 'add' && type(term) === 'String')) {
    return interpolate(a.left, value, type) + interpolate(a.right, value, type);
  }
  return `{${value(term).replaceAll('}', '\\}')}}`;
}

export function nimExpression(term, value, type, helpers) {
  const [key, a] = term;
  if (
    key === 'number' &&
    /^-?\d+$/u.test(a) &&
    (Number(a) < -2147483648 || Number(a) > 2147483647)
  ) {
    return `system.int(${a})`;
  }
  if (Object.hasOwn(operators, key)) {
    return `(${value(a.left)} ${operators[key]} ${value(a.right)})`;
  }
  if (key === 'not') {
    return `(not (${value(a.operand)}))`;
  }
  if (key === 'length') {
    return `${value(a.array)}.len`;
  }
  if (key === 'array') {
    return `@[${a.elements[1].map(value).join(', ')}]`;
  }
  if (key === 'new-array') {
    helpers.set('sequtils', 'import std/sequtils');
    return `newSeqWith(${value(a.length)}, ${value(a.fill)})`;
  }
  if (
    key === 'join' ||
    key === 'format-text' ||
    (key === 'add' && type(term) === 'String')
  ) {
    helpers.set('strformat', 'import std/strformat');
    return `fmt(${JSON.stringify(interpolate(term, value, type))})`;
  }
}

export function nimProgram(rows, { value, types, helpers }, prototypes) {
  const mutable = new Set(
    rows
      .filter(([, key]) => key === 'assign' || key === 'set-element')
      .map(([, , a]) => value(a.name))
  );
  const declarations = [];
  const lines = [];
  function procedure(a) {
    const copies = [];
    const parameters = (a.parameters?.[1] ?? []).map((p) => {
      const id = value(p);
      const copy = mutable.has(id);
      if (copy) {
        copies.push(`    var ${id} = initial${id}`);
      }
      return `${copy ? 'initial' : ''}${id}: ${nimType(types(p))}`;
    });
    const name = value(a.name);
    const signature = `proc ${name}(${parameters.join(', ')}): ${nimType(types(a.name))}`;
    if (prototypes.includes(a)) {
      declarations.push(signature);
    }
    lines.push(`${signature} =`, ...copies);
  }
  // Only locally defined functions have a required result. Library
  // actions such as makeDirectory are procedures without a return value.
  const local = new Set(
    rows
      .filter(
        ([, key]) => key === 'function' || key === 'function-without-parameters'
      )
      .map(([, , a]) => a.name[1])
  );
  function evaluate(expression) {
    const prefix = local.has(expression[1].callee?.[1])
      ? `let ignoredResult${lines.length} = `
      : '';
    return prefix + value(expression);
  }
  function statement(key, a) {
    switch (key) {
      case 'for':
        return `for ${value(a.variable)} in ${value(a.start)} ..< ${value(a.end ?? a.last[1].left)}:`;
      case 'while':
      case 'if':
        return `${key} ${value(a.condition)}:`;
      case 'else':
        return 'else:';
      case 'declare': {
        const name = value(a.name);
        return `${mutable.has(name) ? 'var' : 'let'} ${name} = ${value(a.value)}`;
      }
      case 'assign':
        return `${value(a.name)} = ${value(a.value)}`;
      case 'set-element':
        return `${value(a.name)}[${value(a.index)}] = ${value(a.value)}`;
      case 'evaluate':
        return evaluate(a.expression);
      case 'return-value':
        return `return ${value(a.value)}`;
      case 'print-line':
        return `echo ${value(a.value)}`;
      case 'print':
        return `stdout.write(${value(a.value)})`;
      case 'break-loop':
        return 'break';
      default:
        throw new Error(`Unsupported Nim statement ${key}`);
    }
  }
  for (const [depth, key, a] of rows) {
    if (key === 'function' || key === 'function-without-parameters') {
      procedure(a);
    } else {
      lines.push('    '.repeat(depth) + statement(key, a));
    }
  }
  return [...helpers.values(), ...declarations, ...lines, ''].join('\n');
}
