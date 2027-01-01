// Independently spell the controlled recipes in Rattle's executable Rust subset.
import runtime from '../../../data/runtime/runtime-operations.json' with { type: 'json' };
import { files, operation, symbols } from './recipe-operations.mjs';
import { recipeTree } from './recipe-range.mjs';
import {
  callbackTypes,
  encodeLiteral,
  id,
  scopedRows,
  specializeEmptyArrays,
} from './recipe-signatures.mjs';
import { expandSteps } from './typed-braces.mjs';

const operators = {
  ...symbols,
  equal: '==',
  'not-equal': '!=',
  'integer-divide': '/',
};
const scalars = {
  int: 'i64',
  double: 'f64',
  boolean: 'bool',
  String: 'String',
};
const isFunction = ({ kind }) =>
  kind === 'function' || kind === 'function-without-parameters';

function spelling(type) {
  if (type?.endsWith('[]')) {
    return `Vec<${spelling(type.slice(0, -2))}>`;
  }
  if (!Object.hasOwn(scalars, type)) {
    throw new Error(`Unsupported Rattle type ${type}`);
  }
  return scalars[type];
}

function signatures(rows) {
  const { type, inputs, handles } = callbackTypes(rows);
  const pointers = new Map();
  for (const [param, targets] of inputs) {
    for (const fn of targets) {
      const args = fn.parameters[1].map((p) => spelling(type(p)));
      const result = type(fn.name);
      const signature = `fn(${args.join(', ')})${result ? ` -> ${spelling(result)}` : ''}`;
      if (pointers.has(param) && pointers.get(param) !== signature) {
        throw new Error('Incompatible Rattle callbacks');
      }
      pointers.set(param, signature);
    }
  }
  function annotation(term) {
    const name = id(term);
    // The captured composition recipe accepts both named functions and closures.
    if (handles.has(name) || (handles.size && pointers.has(name))) {
      return 'impl Fn(i64) -> i64';
    }
    return pointers.get(name) ?? spelling(type(term));
  }
  return { type, annotation, handles };
}

function quoted(s) {
  const escapes = {
    '\n': '\\n',
    '\r': '\\r',
    '\t': '\\t',
    '"': '\\"',
    '\\': '\\\\',
  };
  const content = s.replace(/[\p{Cc}"\\]/gu, (char) => {
    if (char.codePointAt(0) > 127) {
      return char;
    }
    return (
      escapes[char] ?? `\\x${char.codePointAt(0).toString(16).padStart(2, '0')}`
    );
  });
  return `"${content}"`;
}

function expressions(type, nameOf) {
  const helpers = new Map();
  const imports = new Set();
  function borrowed(term) {
    return term[0] === 'text' ? value(term) : `&${value(term)}`;
  }
  function owned(term) {
    const text = type(term) === 'String';
    if (term[0] === 'text') {
      return `String::from(${value(term)})`;
    }
    if (
      (text || type(term)?.endsWith('[]')) &&
      ['name', 'element'].includes(term[0])
    ) {
      return `${value(term)}.clone()`;
    }
    return value(term);
  }
  function io(key, a) {
    const kind = key.replace(/(^|-)([a-z])/gu, (_, sep, l) => l.toUpperCase());
    let name = key.replaceAll('-', '_');
    if (runtime.rattle[kind]) {
      name = `ut_${name}`;
      const body = runtime.rattle[kind].replaceAll('@NAME@', name);
      helpers.set(
        name,
        `// Universal Translator I/O operation: ${name}\n${body}`
      );
    } else {
      imports.add(name);
    }
    const args = ['path', 'contents', 'destination', 'size', 'includeProgram']
      .filter((field) => a[field])
      .map((field) =>
        ['size', 'includeProgram'].includes(field)
          ? value(a[field])
          : borrowed(a[field])
      );
    return `${name}(${args.join(', ')})`;
  }
  function call(a) {
    const callee = a.callee ?? a.target;
    const args = a.arguments?.[1] ?? [];
    if (a.target) {
      return `${value(a.target)}(${args.map(owned).join(', ')})`;
    }
    const name = operation(callee[1], 'rust', helpers, '//');
    if (name === callee[1]) {
      return `${nameOf(callee)}(${args.map(owned).join(', ')})`;
    }
    return `${name}(${args.map((term) => (type(term) === 'String' ? borrowed(term) : value(term))).join(', ')})`;
  }
  function binary(key, a) {
    const left = type(a.left);
    const right = type(a.right);
    if (key === 'add' && left === 'String') {
      return `format!("{}{}", ${value(a.left)}, ${value(a.right)})`;
    }
    if (
      left === 'String' &&
      right === 'String' &&
      ['less', 'greater', 'less-or-equal', 'greater-or-equal'].includes(key)
    ) {
      return `(${owned(a.left)} ${operators[key]} ${owned(a.right)})`;
    }
    const real = key === 'divide' || left === 'double' || right === 'double';
    const operand = (term) =>
      real && type(term) === 'int' ? `(${value(term)} as f64)` : value(term);
    return `(${operand(a.left)} ${operators[key]} ${operand(a.right)})`;
  }
  function value(term) {
    const [key, a] = term;
    if (Object.hasOwn(operators, key)) {
      return binary(key, a);
    }
    if (files.has(key) || key === 'process-arguments') {
      return io(key, a);
    }
    switch (key) {
      case 'name':
        return nameOf(term);
      case 'number':
        return a;
      case 'bool':
        return String(a);
      case 'text':
        return quoted(a);
      case 'negate':
        return `(-(${value(a.operand)}))`;
      case 'not':
        return `(!(${value(a.operand)}))`;
      default:
        return compound(key, a);
    }
  }
  function compound(key, a) {
    switch (key) {
      case 'array':
        return `vec![${a.elements[1].map(owned).join(', ')}]`;
      case 'new-array':
        return `vec![${owned(a.fill)}; ${value(a.length)} as usize]`;
      case 'length':
        return `(${value(a.array)}.len() as i64)`;
      case 'element':
        return `${value(a.array)}[${value(a.index)} as usize]`;
      case 'join':
        return `format!("{}{}", ${value(a.left)}, ${value(a.right)})`;
      case 'format-text':
        return `format!("{}", ${value(a.value)})`;
      case 'function-reference':
        return nameOf(a.name);
      case 'lambda':
        if (a.parameters[1].length !== 1) {
          throw new Error('Unsupported Rattle closure arity');
        }
        return `move |${a.parameters[1].map(nameOf).join(', ')}| ${value(a.body)}`;
      case 'invoke':
      case 'invoke-without-arguments':
      case 'call':
      case 'call-without-arguments':
        return call(a);
      default:
        throw new Error(`Unsupported Rattle expression ${key}`);
    }
  }
  return { value, owned, helpers, imports };
}

export function rattleSource(rows) {
  for (const [, key, a] of rows) {
    if (
      key === 'for' &&
      !a.end &&
      (a.last[0] !== 'subtract' ||
        a.last[1].right[0] !== 'number' ||
        a.last[1].right[1] !== '1')
    ) {
      throw new Error('Unexpected inclusive range');
    }
  }
  // Use private loop counters so bounds and strides are evaluated only once.
  const names = new Map();
  const nameOf = (term) => names.get(id(term)) ?? id(term);
  const program = scopedRows(expandSteps(rows, 'machine'), (name, literal) =>
    names.set(
      name,
      /^[A-Za-z]+$/u.test(literal) ? literal : encodeLiteral(literal)
    )
  );
  specializeEmptyArrays(program);
  const { type, annotation, handles } = signatures(program);
  const { value, owned, helpers, imports } = expressions(type, nameOf);
  const tree = recipeTree(program);
  function statement(a) {
    switch (a.kind) {
      case 'declare': {
        const suffix = handles.has(id(a.name)) ? '' : `: ${annotation(a.name)}`;
        return `let ${mutable.has(id(a.name)) ? 'mut ' : ''}${nameOf(a.name)}${suffix} = ${owned(a.value)}`;
      }
      case 'assign':
        return `${nameOf(a.name)} = ${owned(a.value)}`;
      case 'array-append':
        return `${nameOf(a.array)}.push(${owned(a.value)})`;
      case 'set-element':
        return `${nameOf(a.name)}[${value(a.index)} as usize] = ${owned(a.value)}`;
      case 'evaluate':
        return value(a.expression);
      case 'return-value':
        return `return ${owned(a.value)}`;
      case 'break-loop':
        return 'break';
      case 'print':
      case 'print-line':
        return `${a.kind === 'print' ? 'print' : 'println'}!("{}", ${value(a.value)})`;
      default:
        throw new Error(`Unsupported Rattle statement ${a.kind}`);
    }
  }
  function block(items, depth) {
    const indent = '    '.repeat(depth);
    const lines = [];
    for (const a of items) {
      if (['while', 'if', 'else'].includes(a.kind)) {
        const head =
          a.kind === 'else' ? 'else' : `${a.kind} ${value(a.condition)}`;
        lines.push(
          `${indent + head} {`,
          ...block(a.body, depth + 1),
          `${indent}}`
        );
      } else {
        lines.push(`${indent + statement(a)};`);
      }
    }
    return lines;
  }
  const mutable = new Set();
  for (const [, key, a] of program) {
    if (['assign', 'set-element', 'array-append'].includes(key)) {
      mutable.add(id(a.name ?? a.array));
    }
  }
  function procedure(a) {
    // Parameters enter by value. Bind explicit mutable locals for assigned inputs.
    const setup = [];
    const params = a.parameters[1].map((p) => {
      const name = nameOf(p);
      const t = annotation(p);
      if (!mutable.has(id(p))) {
        return `${name}: ${t}`;
      }
      setup.push(`    let mut ${name}: ${t} = input${name};`);
      return `input${name}: ${t}`;
    });
    const result =
      type(a.name) || handles.has(id(a.name))
        ? ` -> ${annotation(a.name)}`
        : '';
    return [
      `fn ${nameOf(a.name)}(${params.join(', ')})${result} {`,
      ...setup,
      ...block(a.body, 1),
      '}',
      '',
    ];
  }
  const functions = tree.filter(isFunction).flatMap(procedure);
  const main = block(
    tree.filter((a) => !isFunction(a)),
    1
  );
  const header = imports.size
    ? [
        'mod common_library;',
        `use common_library::{${[...imports].join(', ')}};`,
      ]
    : [];
  return [
    ...header,
    ...helpers.values(),
    ...functions,
    'fn main() {',
    ...main,
    '}',
    '',
  ].join('\n');
}
