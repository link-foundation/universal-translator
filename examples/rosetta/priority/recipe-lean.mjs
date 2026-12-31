// Independent Lean 4 inputs from controlled Python recipe rows.
import { proofRadix } from './recipe-proof-radix.mjs';
import printing from '../../../data/runtime/real-printing.json' with { type: 'json' };
import { files, operation, symbols } from './recipe-operations.mjs';
import { recipeTree } from './recipe-range.mjs';
import {
  callbackTypes,
  id,
  scopedRows,
  specializeEmptyArrays,
} from './recipe-signatures.mjs';
import { expandSteps } from './typed-braces.mjs';

const operators = { ...symbols, equal: '==', 'not-equal': '!=' };
const library = new Set([...files, 'process-arguments']);
const isFunction = ({ kind }) =>
  kind === 'function' || kind === 'function-without-parameters';
const names = {
  int: 'Int',
  boolean: 'Bool',
  double: 'Float',
  String: 'String',
  'int[]': 'Array Int',
  'double[]': 'Array Float',
  'String[]': 'Array String',
};

function signatures(rows) {
  const { type, inputs, handles } = callbackTypes(rows);
  const callbacks = new Map();
  function spelling(term) {
    const t =
      (term[0] === 'name' && callbacks.get(id(term))) || names[type(term)];
    if (!t) {
      throw new Error('Unknown Lean recipe type');
    }
    return t;
  }
  for (const [param, targets] of inputs) {
    const choices = new Set();
    for (const fn of targets) {
      const args = fn.parameters[1].map(spelling);
      const result = type(fn.name) ? spelling(fn.name) : 'IO Unit';
      choices.add(`(${args.join(' → ') || 'Unit'} → ${result})`);
    }
    if (choices.size !== 1) {
      throw new Error('Inconsistent Lean callbacks');
    }
    callbacks.set(param, [...choices][0]);
  }
  for (const handle of handles) {
    callbacks.set(handle, '(Int → Int)');
  }
  return { type, spelling };
}

function contains(term, predicate) {
  return (
    term &&
    typeof term === 'object' &&
    (predicate(term) ||
      Object.values(term).some((item) => contains(item, predicate)))
  );
}

// A procedure and all callers of an effectful function run in IO.
function effects(functions) {
  const io = new Set(['random-below']);
  let count;
  do {
    count = io.size;
    for (const fn of functions) {
      if (
        contains(
          fn.body,
          (a) =>
            ['print', 'print-line', 'evaluate'].includes(a.kind) ||
            library.has(a[0]) ||
            io.has(a.callee?.[1])
        )
      ) {
        io.add(id(fn.name));
      }
    }
  } while (count !== io.size);
  return io;
}

function binary(key, { left, right }, type, value, io) {
  // A lift in the right operand of && or || runs before Lean evaluates
  // the operator. Keep both effects inside the selected IO actions.
  if (
    (key === 'and' || key === 'or') &&
    contains(right, (a) => library.has(a[0]) || io.has(a.callee?.[1]))
  ) {
    const action = key === 'and' ? 'andM' : 'orM';
    const branch = (t) => `(do return (${value(t)} : Bool))`;
    return `(← _root_.${action} ${branch(left)} ${branch(right)})`;
  }
  if (key === 'integer-divide' || key === 'remainder') {
    return `(Int.${key === 'remainder' ? 'tmod' : 'tdiv'} ${value(left)} ${value(right)})`;
  }
  const real =
    key === 'divide' || [left, right].some((t) => type(t) === 'double');
  const operand = (t) =>
    real && type(t) === 'int' ? `(Float.ofInt ${value(t)})` : value(t);
  return `(${operand(left)} ${operators[key]} ${operand(right)})`;
}

function expressions(type, name, io) {
  const helpers = new Map();
  const runtime = { helpers, strings: new Map() };
  let interpolating = false;
  function printed(term) {
    const result = value(term);
    if (type(term) !== 'double') {
      return result;
    }
    helpers.set('realText', printing.lean.replaceAll('$TEXT$', 'realText'));
    return `(realText ${result})`;
  }
  function part(term) {
    const [key, a] = term;
    if (key === 'text') {
      return JSON.stringify(a).slice(1, -1).replaceAll('{', '\\{');
    }
    if (key === 'join' || (key === 'add' && type(term) === 'String')) {
      return part(a.left) + part(a.right);
    }
    if (key === 'format-text') {
      return part(a.value);
    }
    if (interpolating) {
      throw new Error('Nested Lean interpolation');
    }
    interpolating = true;
    const text = printed(term);
    interpolating = false;
    return `{${text}}`;
  }
  const application = (fn, args, lift) =>
    `(${lift ? '← ' : ''}${fn} ${args.map(value).join(' ') || '()'})`;
  function call(term) {
    const { callee, arguments: args } = term[1];
    const key = callee[1];
    if (key.endsWith('-radix')) {
      throw new Error('Unsupported Lean radix operation');
    }
    const fn = operation(key, 'lean', helpers, '--');
    return application(
      fn === key ? id(callee) : fn,
      args?.[1] ?? [],
      io.has(key) && type(term)
    );
  }
  function value(term) {
    const [key, a] = term;
    if (key === 'add' && type(term) === 'String') {
      return `(s!"${part(term)}")`;
    }
    if (Object.hasOwn(operators, key) || key === 'integer-divide') {
      return binary(key, a, type, value, io);
    }
    if (library.has(key)) {
      runtime.library = true;
      if (key === 'process-arguments') {
        runtime.arguments = true;
      }
      const method = key.replace(/-([a-z])/gu, (_, c) => c.toUpperCase());
      return application(
        `CommonLibrary.${method}`,
        Object.values(a),
        !/^(write|append|remove|make|rename)-/u.test(key)
      );
    }
    return atom(term);
  }
  function atom(term) {
    const [key, a] = term;
    switch (key) {
      case 'name':
        return name(term);
      case 'number':
        return `(${a} : ${names[type(term)]})`;
      case 'bool':
        return JSON.stringify(a);
      case 'text': {
        if (!interpolating) {
          return JSON.stringify(a);
        }
        // Avoid embedding a quoted string inside a format expression.
        if (!runtime.strings.has(a)) {
          runtime.strings.set(a, `text${runtime.strings.size}`);
        }
        return runtime.strings.get(a);
      }
      case 'join':
      case 'format-text':
        return `(s!"${part(term)}")`;
      default:
        return compound(term);
    }
  }
  function compound(term) {
    const [key, a] = term;
    switch (key) {
      case 'call':
      case 'call-without-arguments':
        return call(term);
      case 'invoke':
      case 'invoke-without-arguments':
        return application(value(a.target), a.arguments?.[1] ?? [], false);
      case 'function-reference':
        return id(a.name);
      case 'lambda':
        if (a.parameters[1].length !== 1) {
          throw new Error('Expected unary Lean closure');
        }
        return `(fun (${id(a.parameters[1][0])} : Int) => ${value(a.body)})`;
      default:
        return arrayOrUnary(key, a);
    }
  }
  function arrayOrUnary(key, a) {
    switch (key) {
      case 'array':
        return `#[${a.elements[1].map(value).join(', ')}]`;
      case 'new-array':
        if (
          a.length[0] === 'number' &&
          a.length[1] === '0' &&
          ['number', 'text', 'bool'].includes(a.fill[0])
        ) {
          return '#[]';
        }
        return `(Array.replicate (Int.toNat ${value(a.length)}) ${value(a.fill)})`;
      case 'length':
        return `(Int.ofNat ${name(a.array)}.size)`;
      case 'element':
        return `${name(a.array)}[Int.toNat ${value(a.index)}]!`;
      case 'not':
        return `(!${value(a.operand)})`;
      case 'negate':
        return `(-${value(a.operand)})`;
      default:
        throw new Error(`Unsupported Lean expression ${key}`);
    }
  }
  return { value, printed, runtime };
}

function checkRanges(rows) {
  for (const [, kind, a] of rows) {
    if (
      kind === 'for' &&
      !a.end &&
      (a.last[0] !== 'subtract' ||
        a.last[1].right[0] !== 'number' ||
        a.last[1].right[1] !== '1')
    ) {
      throw new Error('Expected inclusive range ending in stop - 1');
    }
  }
}

export function leanSource(rows) {
  checkRanges(rows);
  const literals = new Map();
  const name = (term) => literals.get(id(term)) ?? id(term);
  const program = scopedRows(
    expandSteps(proofRadix(rows), 'machine'),
    (key, text) => literals.set(key, text)
  );
  specializeEmptyArrays(program);
  const mutable = new Set();
  const appended = new Set();
  for (const [, key, a] of program) {
    if (key === 'assign' || key === 'set-element') {
      mutable.add(id(a.name));
    }
    if (key === 'array-append') {
      mutable.add(id(a.array));
      appended.add(id(a.array));
    }
  }
  const tree = recipeTree(program);
  const functions = tree.filter(isFunction);
  const io = effects(functions);
  const { type, spelling } = signatures(program);
  const { value, printed, runtime } = expressions(type, name, io);
  function statement(a) {
    switch (a.kind) {
      case 'declare':
        return `let ${mutable.has(id(a.name)) ? 'mut ' : ''}${name(a.name)} : ${spelling(a.name)} := ${value(a.value)}`;
      case 'assign':
        return `${name(a.name)} := ${value(a.value)}`;
      case 'set-element':
        return `${name(a.name)} := ${name(a.name)}.set! (Int.toNat ${value(a.index)}) ${value(a.value)}`;
      case 'array-append':
        return `${name(a.array)} := Array.push ${name(a.array)} ${value(a.value)}`;
      case 'if':
        return `if ${value(a.condition)} then`;
      case 'else':
        return 'else';
      case 'while':
        return `while ${value(a.condition)} do`;
      case 'return-value':
        return `return ${value(a.value)}`;
      case 'break-loop':
        return 'break';
      case 'evaluate':
        return value(a.expression);
      case 'print':
      case 'print-line':
        return `IO.${a.kind === 'print' ? 'print' : 'println'} ${printed(a.value)}`;
      default:
        throw new Error(`Unsupported Lean statement ${a.kind}`);
    }
  }
  function block(body, indent = '  ') {
    return body.flatMap((a) => {
      // Keep a fresh growable local when extending a file's lines.
      if (
        a.kind === 'declare' &&
        a.value[0] === 'read-file-lines' &&
        appended.has(id(a.name))
      ) {
        const out = name(a.name),
          input = `lines${out}`,
          index = `index${out}`;
        return [
          `let ${input} : Array String := ${value(a.value)}`,
          `let mut ${out} : Array String := #[]`,
          `for ${index} in (0 : Int)...<(Int.ofNat ${input}.size) do`,
          `  ${out} := Array.push ${out} ${input}[Int.toNat ${index}]!`,
        ].map((line) => indent + line);
      }
      return [indent + statement(a), ...block(a.body, `${indent}  `)];
    });
  }
  function bodyLines(items) {
    runtime.strings.clear();
    const lines = block(items);
    const bindings = [...runtime.strings].map(
      ([text, key]) => `  let ${key} : String := ${JSON.stringify(text)}`
    );
    return [...bindings, ...lines];
  }
  function alwaysReturns(items) {
    const last = items.at(-1);
    const branch = items.at(-2);
    return (
      last?.kind === 'return-value' ||
      (last?.kind === 'else' &&
        branch?.kind === 'if' &&
        alwaysReturns(branch.body) &&
        alwaysReturns(last.body))
    );
  }
  function procedure(fn) {
    const setup = [];
    const params = fn.parameters[1].map((p) => {
      const input = mutable.has(id(p)) ? `initial${name(p)}` : name(p);
      if (input !== name(p)) {
        setup.push(`  let mut ${name(p)} : ${spelling(p)} := ${input}`);
      }
      return `(${input} : ${spelling(p)})`;
    });
    const returns = contains(fn.body, (a) => a.kind === 'return-value');
    const result = returns ? spelling(fn.name) : 'Unit';
    const signature = io.has(id(fn.name))
      ? `IO ${result.startsWith('Array ') ? `(${result})` : result} := do`
      : `${result} := Id.run do`;
    const body = bodyLines(fn.body);
    if (returns && !alwaysReturns(fn.body)) {
      body.push('  return default');
    }
    return [
      `partial def ${id(fn.name)} ${params.join(' ') || '(_ : Unit)'} : ${signature}`,
      ...setup,
      ...body,
      '',
    ];
  }
  const definitions = functions.flatMap(procedure);
  if (
    functions.some((fn, i) =>
      contains(
        fn.body,
        (a) =>
          a.callee &&
          functions.slice(i + 1).some((f) => id(f.name) === a.callee[1])
      )
    )
  ) {
    definitions.unshift('mutual');
    definitions.push('end', '');
  }
  const main = bodyLines(tree.filter((a) => !isFunction(a)));
  return [
    ...(runtime.library ? ['import CommonLibrary', ''] : []),
    ...runtime.helpers.values(),
    ...definitions,
    ...(runtime.arguments
      ? [
          'def main (utArguments : List String) : IO Unit := do',
          '  CommonLibrary.setProcessArguments utArguments',
        ]
      : ['def main : IO Unit := do']),
    ...main,
    '',
  ].join('\n');
}
