// Independent WAT assembler input from the controlled recipe rows. Keep the
// producer separate from both translators and their lowering implementations.
import { createHash } from 'node:crypto';
import { Buffer } from 'node:buffer';

export const wasmFile = new URL('./wasm-inputs.jsonl', import.meta.url);
const digest = (value) => createHash('sha256').update(value).digest('hex');
const signatures = {
  print_integer: ' (param i64)',
  print_newline: '',
  print_text_value: ' (param i64)',
  text_value: ' (param i32 i32) (result i64)',
  join_text: ' (param i64 i64) (result i64)',
};
const operators = {
  add: 'add',
  subtract: 'sub',
  multiply: 'mul',
  equal: 'eq',
  greater: 'gt_s',
  less: 'lt_s',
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
    return `unicode${value.codePointAt(0)}`;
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
      ...(data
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
    if (kind === 'call') {
      return [
        ...value.arguments[1].flatMap((arg) => this.expression(arg)),
        `call $${identifier(value.callee)}`,
      ];
    }
    if (kind === 'join' || Object.hasOwn(operators, kind)) {
      return [
        ...this.expression(value.left),
        ...this.expression(value.right),
        this.isText([kind, value])
          ? this.module.host('join_text')
          : `i64.${operators[kind]}`,
      ];
    }
    throw Error(`Unsupported expression ${kind}`);
  }
  isText([kind, value]) {
    return (
      (kind === 'add' && this.isText(value.left) && this.isText(value.right)) ||
      kind === 'text' ||
      kind === 'join' ||
      (kind === 'name' && this.text.has(value))
    );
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
      ...this.block(row.body),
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
  block(rows) {
    const out = [];
    for (const [index, row] of rows.entries()) {
      switch (row.kind) {
        case 'return-value':
          if (index !== rows.length - 1) {
            throw Error('Non-tail return');
          }
          this.locals.add('answer');
          out.push(...this.expression(row.value), 'local.set $answer');
          break;
        case 'if': {
          if (this.conditional(rows, index, out)) {
            return out;
          }
          break;
        }
        case 'else':
          break;
        case 'for':
          out.push(...this.loop(row));
          break;
        case 'declare':
        case 'assign': {
          const id = identifier(row.name);
          this.locals.add(id);
          if (this.isText(row.value)) {
            this.text.add(id);
          }
          out.push(...this.expression(row.value), `local.set $${id}`);
          break;
        }
        case 'print-line':
          out.push(
            ...this.expression(row.value),
            this.module.host(
              this.isText(row.value) ? 'print_text_value' : 'print_integer'
            ),
            this.module.host('print_newline')
          );
          break;
        default:
          throw Error(`Unsupported statement ${row.kind}`);
      }
    }
    return out;
  }
  write(rows, fn) {
    const params = fn?.parameters[1].map(identifier) ?? [];
    const head = fn
      ? `$${identifier(fn.name)}${params
          .map((id) => ` (param $${id} i64)`)
          .join('')} (result i64)`
      : '(export "main")';
    const code = this.block(rows);
    if (fn) {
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
  for (const item of tree(rows)) {
    if (item.kind === 'function') {
      new Procedure(module).write(item.body, item);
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
