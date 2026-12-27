// Independent WAT assembler input from the controlled recipe rows. Keep the
// producer separate from both translators and their lowering implementations.
import { createHash } from 'node:crypto';
import { Buffer } from 'node:buffer';

export const wasmFile = new URL('./wasm-inputs.jsonl', import.meta.url);
const digest = (value) => createHash('sha256').update(value).digest('hex');
const signatures = {
  text_scalar_length: ' (param i64) (result i64)',
  text_scalar_at: ' (param i64 i64) (result i64)',
  text_scalar_compare: ' (param i64 i64) (result i64)',
  text_scalar_slice: ' (param i64 i64 i64) (result i64)',
  show_integer: ' (param i64) (result i64)',
  print_integer: ' (param i64)',
  print_newline: '',
  print_text_value: ' (param i64)',
  text_value: ' (param i32 i32) (result i64)',
  join_text: ' (param i64 i64) (result i64)',
};
const operators = {
  'integer-divide': 'div_s',
  remainder: 'rem_s',
  'greater-or-equal': 'ge_s',
  'less-or-equal': 'le_s',
  add: 'add',
  subtract: 'sub',
  multiply: 'mul',
  equal: 'eq',
  'not-equal': 'ne',
  greater: 'gt_s',
  less: 'lt_s',
};

const inverse = {
  equal: 'not-equal',
  'not-equal': 'equal',
  less: 'greater-or-equal',
  greater: 'less-or-equal',
  'greater-or-equal': 'less',
  'less-or-equal': 'greater',
};
const scalarCalls = {
  'scalar-length': 'text_scalar_length',
  'scalar-at': 'text_scalar_at',
  'scalar-compare': 'text_scalar_compare',
  'scalar-slice': 'text_scalar_slice',
};

function tree(rows) {
  const root = [];
  const stack = [root];
  for (const [level, kind, fields] of rows) {
    const body = [];
    stack[level].push({ kind, ...fields, body });
    stack[level + 1] = body;
  }
  return root;
}
function identifier([kind, value]) {
  if (kind === 'literal-name') {
    return `unicode${Array.from(value, (c) => c.codePointAt(0)).join('_')}`;
  }
  if (kind !== 'name' || !/^var\d+$/u.test(value)) {
    throw Error('Expected recipe variable');
  }
  return value;
}

class Module {
  imports = new Set();
  bytes = [];
  bodies = [];
  textFunctions = new Set();
  host(id) {
    this.imports.add(id);
    return `call $${id}`;
  }
  literal(text) {
    const offset = this.bytes.length;
    this.bytes.push(...Buffer.from(text));
    return [
      `i32.const ${offset}`,
      `i32.const ${this.bytes.length - offset}`,
      this.host('text_value'),
    ];
  }
  source() {
    const imports = [...this.imports].map(
      (id) => `(import "env" "${id}" (func $${id}${signatures[id]}))`
    );
    const data = this.bytes
      .map((value) => `\\${value.toString(16).padStart(2, '0')}`)
      .join('');
    return [
      '(module',
      ...imports,
      ...(this.imports.has('text_value')
        ? ['(memory (export "memory") 1)', `(data (i32.const 0) "${data}")`]
        : []),
      ...this.bodies,
      ')',
      '',
    ].join('\n');
  }
}

class Procedure {
  locals = new Set();
  text = new Set();
  constructor(module) {
    this.module = module;
  }
  expression([kind, value]) {
    if (kind === 'number' && /^-?\d+$/u.test(value)) {
      return [`i64.const ${value}`];
    }
    if (kind === 'text') {
      return this.module.literal(value);
    }
    if (kind === 'name' || kind === 'literal-name') {
      return [`local.get $${identifier([kind, value])}`];
    }
    if (kind === 'call-without-arguments') {
      return [`call $${identifier(value.callee)}`];
    }
    if (kind === 'negate') {
      return ['i64.const 0', ...this.expression(value.operand), 'i64.sub'];
    }
    if (kind === 'call') {
      const name = value.callee[1];
      return [
        ...value.arguments[1].flatMap((arg) => this.expression(arg)),
        Object.hasOwn(scalarCalls, name)
          ? this.module.host(scalarCalls[name])
          : `call $${identifier(value.callee)}`,
      ];
    }
    if (kind === 'join' || Object.hasOwn(operators, kind)) {
      if (this.isText([kind, value])) {
        return [
          ...this.asText(value.left),
          ...this.asText(value.right),
          this.module.host('join_text'),
        ];
      }
      return [
        ...this.expression(value.left),
        ...this.expression(value.right),
        ...(Object.hasOwn(inverse, kind) && this.isText(value.left)
          ? [this.module.host('text_scalar_compare'), 'i64.const 0']
          : []),
        `i64.${operators[kind]}`,
      ];
    }
    throw Error(`Unsupported expression ${kind}`);
  }
  asText(term) {
    const code = this.expression(term);
    return this.isText(term)
      ? code
      : [...code, this.module.host('show_integer')];
  }
  isText([kind, value]) {
    return (
      (kind === 'add' && this.isText(value.left) && this.isText(value.right)) ||
      (kind === 'call' &&
        (['scalar-at', 'scalar-slice'].includes(value.callee[1]) ||
          this.module.textFunctions.has(value.callee[1]))) ||
      kind === 'text' ||
      kind === 'join' ||
      ((kind === 'name' || kind === 'literal-name') &&
        this.text.has(identifier([kind, value])))
    );
  }

  // If a range loop only breaks on its final iteration, guard the
  // remaining body with the inverse condition instead.
  loopBody(row) {
    const result = [];
    for (const [i, part] of row.body.entries()) {
      if (
        part.kind === 'if' &&
        part.body.length === 1 &&
        part.body[0].kind === 'break-loop'
      ) {
        const [kind, comparison] = part.condition;
        const [op, bound] = row.last;
        if (
          kind !== 'equal' ||
          identifier(comparison.left) !== identifier(row.variable) ||
          op !== 'subtract' ||
          bound.right[1] !== '1' ||
          Number(bound.left[1]) - 1 !== Number(comparison.right[1])
        ) {
          throw Error('Unsupported break');
        }
        result.push({
          ...part,
          condition: ['not-equal', comparison],
          body: row.body.slice(i + 1),
        });
        return result;
      }
      result.push(part);
    }
    return result;
  }
  loop(row) {
    const name = identifier(row.variable);
    this.locals.add(name);
    const set = `local.set $${name}`;
    const get = `local.get $${name}`;
    return [
      ...this.expression(row.start),
      set,
      'block',
      'loop',
      get,
      ...this.expression(row.last),
      'i64.gt_s',
      'br_if 1',
      ...this.block(this.loopBody(row)),
      get,
      'i64.const 1',
      'i64.add',
      set,
      'br 0',
      'end',
      'end',
    ];
  }
  conditional(rows, index, out) {
    const row = rows[index];
    const next = rows[index + 1];
    const tail =
      row.body.at(-1).kind === 'return-value' && next && next.kind !== 'else';
    out.push(...this.expression(row.condition), 'if', ...this.block(row.body));
    if (next?.kind === 'else' || tail) {
      out.push('else', ...this.block(tail ? rows.slice(index + 1) : next.body));
    }
    out.push('end');
    return tail;
  }
  print(row, out) {
    out.push(
      ...this.expression(row.value),
      this.module.host(
        this.isText(row.value) ? 'print_text_value' : 'print_integer'
      ),
      ...(row.kind === 'print-line' ? [this.module.host('print_newline')] : [])
    );
  }
  store(id, value, out) {
    this.locals.add(id);
    if (this.isText(value)) {
      this.text.add(id);
    }
    out.push(...this.expression(value), `local.set $${id}`);
  }
  block(rows) {
    const out = [];
    for (const [index, row] of rows.entries()) {
      switch (row.kind) {
        case 'return-value':
          if (index !== rows.length - 1) {
            throw Error('Non-tail return');
          }
          this.store('answer', row.value, out);
          break;
        case 'if': {
          if (this.conditional(rows, index, out)) {
            return out;
          }
          break;
        }
        case 'else':
          break;
        case 'while': {
          const [kind, fields] = row.condition;
          if (!Object.hasOwn(inverse, kind)) {
            throw new Error('unsupported loop guard');
          }
          out.push(
            'block',
            'loop',
            ...this.expression([inverse[kind], fields]),
            'br_if 1',
            ...this.block(row.body),
            'br 0',
            'end',
            'end'
          );
          break;
        }
        case 'for':
          out.push(...this.loop(row));
          break;
        case 'declare':
        case 'assign': {
          const id = identifier(row.name);
          this.store(id, row.value, out);
          break;
        }
        case 'evaluate':
          out.push(...this.expression(row.expression));
          break;
        case 'print':
        case 'print-line':
          this.print(row, out);
          break;
        default:
          throw Error(`Unsupported statement ${row.kind}`);
      }
    }
    return out;
  }
  signature(rows, fn, params, code) {
    if (rows.at(-1).value && this.isText(rows.at(-1).value)) {
      this.module.textFunctions.add(identifier(fn.name));
    }
    // i64 can represent either integers or text handles. Identify text
    // slots with the host ABI's stack-neutral signature prefix. Slot 0
    // identifies the result, and parameters are numbered from 1.
    const slots = params.flatMap((id, i) => (this.text.has(id) ? [i + 1] : []));
    if (this.module.textFunctions.has(identifier(fn.name))) {
      slots.unshift(0);
    }
    if (slots.length) {
      code.unshift(
        `;; @types ${[0, ...params.map((_, i) => i + 1)]
          .map((i) => (slots.includes(i) ? 'text' : '_'))
          .join(' ')}`,
        'i64.const -9223372036854775808',
        'drop',
        ...[slots.length, ...slots].flatMap((n) => [`i32.const ${n}`, 'drop'])
      );
    }
  }
  inferTextTypes(main, fn, params, rows) {
    for (const { value } of main) {
      if (
        value?.[0] === 'call' &&
        identifier(value[1].callee) === identifier(fn.name)
      ) {
        value[1].arguments[1].forEach((arg, index) => {
          if (arg[0] === 'text') {
            this.text.add(params[index]);
          }
        });
      }
    }
    if (
      rows.some((row) => row.kind === 'return-value' && this.isText(row.value))
    ) {
      this.module.textFunctions.add(identifier(fn.name));
    }
  }
  write(rows, fn, main = []) {
    const returns = fn?.kind === 'function';
    const params = fn?.parameters?.[1].map(identifier) ?? [];
    const head = fn
      ? `$${identifier(fn.name)}${params
          .map((id) => ` (param $${id} i64)`)
          .join('')}${returns ? ' (result i64)' : ''}`
      : '(export "main")';
    if (returns) {
      this.inferTextTypes(main, fn, params, rows);
    }
    const code = this.block(rows);
    // A zero i64 is not a text handle. Initialize text slots outside all
    // control frames so a branch can assign them without changing type.
    for (const name of this.text) {
      if (this.locals.has(name) && !params.includes(name)) {
        code.unshift(...this.module.literal(''), `local.set $${name}`);
      }
    }
    if (returns) {
      this.signature(rows, fn, params, code);
      code.push('local.get $answer');
    }
    const locals = [...this.locals]
      .filter((id) => !params.includes(id))
      .map((id) => `(local $${id} i64)`);
    this.module.bodies.push(
      `(func ${head}`,
      ...[...locals, ...code].map((line) => `  ${line}`),
      ')'
    );
  }
}
export function renderWat(rows) {
  const module = new Module();
  const main = [];
  const all = tree(rows);
  for (const item of all) {
    if (
      item.kind === 'function' ||
      item.kind === 'function-without-parameters'
    ) {
      new Procedure(module).write(item.body, item, all);
    } else {
      main.push(item);
    }
  }
  new Procedure(module).write(main);
  return module.source();
}

export function wasmEntry(
  { pageid, revision, pythonSha256, rows },
  test,
  wasm
) {
  if (
    test?.revision !== revision ||
    digest(test.sources.python) !== pythonSha256
  ) {
    throw Error(`Stale WebAssembly recipe ${pageid}`);
  }
  const wat = renderWat(rows);
  return {
    wat,
    entry: {
      pageid,
      sha256: digest(
        JSON.stringify([pageid, revision, pythonSha256, rows, wat, wasm])
      ),
      wasm,
    },
  };
}
export function attachWasm(contracts, lines, manifest) {
  const recipes = new Map(
    lines.map((line) => {
      const recipe = JSON.parse(line);
      return [recipe.pageid, recipe];
    })
  );
  for (const line of manifest.trimEnd().split('\n')) {
    const { pageid, wasm, sha256 } = JSON.parse(line);
    const test = contracts.get(pageid);
    const { wat, entry } = wasmEntry(recipes.get(pageid), test, wasm);
    if (
      entry.sha256 !== sha256 ||
      !wasm.startsWith('AGFzbQ') ||
      Buffer.from(wasm, 'base64').toString('base64') !== wasm
    ) {
      throw Error(`Changed WebAssembly input ${pageid}`);
    }
    const binaries = (test.binaries ??= {});
    if (Object.hasOwn(test.sources, 'wat') || Object.hasOwn(binaries, 'wasm')) {
      throw Error(`Duplicate WebAssembly input ${pageid}`);
    }
    test.sources.wat = wat;
    binaries.wasm = test.runs.map(() => wasm);
  }
}
