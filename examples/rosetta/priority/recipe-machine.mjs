// Recursively lower control flow once for native machine fixtures. Keep
// scalar types, host operations and branch targets until target emission.
import { files } from './recipe-operations.mjs';
import { BindingConflict, system } from './typed-inference.mjs';
import { entryBody, expandSteps, infer } from './typed-braces.mjs';
import { typedAppends } from './typed-growth.mjs';
import { proofRadix } from './recipe-proof-radix.mjs';
import { scopedLocals, scopedRows } from './recipe-signatures.mjs';
import { recipeTree } from './recipe-range.mjs';
import { resolveEmptyArrays } from './typed-arrays.mjs';
import { expandActions, typedCallbacks } from './typed-callbacks.mjs';

export const arithmetic = {
  add: 'add',
  subtract: 'sub',
  multiply: 'mul',
  'integer-divide': 'sdiv',
  remainder: 'srem',
};
export const floating = {
  add: 'add',
  subtract: 'sub',
  multiply: 'mul',
  divide: 'div',
};
export const predicates = {
  equal: 'eq',
  'not-equal': 'ne',
  less: 'slt',
  greater: 'sgt',
  'greater-or-equal': 'sge',
  'less-or-equal': 'sle',
};
export const hostFunctions = {
  'random-below': 'random_below',
  'scalar-length': 'text_scalar_length',
  'scalar-at': 'text_scalar_at',
  'scalar-slice': 'text_scalar_slice',
  'scalar-compare': 'text_scalar_compare',
  'scalar-characters': 'text_scalar_characters',
};
// Machine host calls return a word even for effects. Array results need
// a vector descriptor on managed targets and linear memory in WebAssembly.
export const arrayHosts = new Set([
  ...Object.entries(system)
    .filter(([, [type]]) => type.endsWith('[]'))
    .map(([name]) => name.replaceAll('-', '_')),
  'text_scalar_characters',
]);
export function ioArguments(key, fields) {
  if (!files.has(key)) {
    throw new Error(`Unsupported machine operation ${key}`);
  }
  // Recipe field order need not match the host calling convention.
  switch (key) {
    case 'read-character':
    case 'read-line':
      return [];
    case 'write-file':
    case 'write-file-bytes':
    case 'append-file':
      return [fields.path, fields.contents];
    case 'rename-path':
      return [fields.path, fields.destination];
    case 'try-truncate-file':
      return [fields.path, fields.size];
    default:
      return [fields.path];
  }
}
export const ioEffect = (key) => files.has(key) && system[key][0] === 'void';
const isFunction = (row) =>
  ['function', 'function-without-parameters'].includes(row.kind);
export function id([kind, name]) {
  if (kind !== 'name' || !/^(?:var|pos)\d+$/u.test(name)) {
    throw new Error('Expected private machine name');
  }
  return name;
}
// This ABI represents flags as integer words. Keep the explicit comparisons
// with zero on readback. A JavaScript boolean would have different equality.
export const annotation = (t) =>
  ({ String: 'text', 'String[]': 'array<text>' })[t] ?? '_';

export function realBits(value) {
  const bytes = Buffer.alloc(8);
  bytes.writeDoubleBE(value);
  return `0x${bytes.toString('hex').toUpperCase()}`;
}

export class MachineProcedure {
  lines = [];
  slots = new Map();
  serial = 0;
  terminated = false;
  constructor(module, params) {
    this.module = module;
    for (const param of params) {
      this.slots.set(id(param), this.type(param));
    }
  }
  realPair({ left, right }) {
    const real = this.type(left) === 'double';
    if (real !== (this.type(right) === 'double')) {
      throw new Error('Unsupported mixed machine operands');
    }
    return real;
  }
  type(term) {
    return this.module.type(term);
  }
  printValue(term) {
    const type = this.type(term);
    if (type !== 'double') {
      return this.printWord(term, type === 'String');
    }
    if (term[0] !== 'number') {
      throw new Error('Expected real literal');
    }
    // Keep real values numeric all the way to the target's printing ABI.
    this.module.realOutput = true;
    return this.printReal(Number(term[1]));
  }
  fresh() {
    return `r${this.serial++}`;
  }
  // Branch directly on a comparison. Split logical operands into successive
  // blocks so the second operand executes only when the first requires it.
  branch(term, yes, no) {
    const [key, a] = term;
    if (key === 'not') {
      return this.branch(a.operand, no, yes);
    }
    if (key === 'and' || key === 'or') {
      const next = this.fresh();
      if (key === 'and') {
        this.branch(a.left, next, no);
      } else {
        this.branch(a.left, yes, next);
      }
      this.label(next);
      return this.branch(a.right, yes, no);
    }
    this.compare(term, yes, no);
  }
  conditional(row, other, loop) {
    const yes = this.fresh();
    const done = this.fresh();
    // Preserve an explicit false edge for statements such as an indexed
    // store. A join immediately after the store looks like a missing arm
    // to stack readers that reconstruct conditionals from jump targets.
    const separate = other || row.body.at(-1)?.kind === 'set-element';
    const no = separate ? this.fresh() : done;
    this.branch(row.condition, yes, no);
    this.label(yes);
    this.block(row.body, loop);
    const returned = this.terminated;
    this.jump(done);
    if (separate) {
      this.label(no);
      this.block(other?.body ?? [], loop);
      if (returned && this.terminated) {
        return;
      }
      this.jump(done);
    }
    this.label(done);
  }
  loop(row) {
    const head = this.fresh();
    const body = this.fresh();
    const end = this.fresh();
    this.jump(head);
    this.label(head);
    this.branch(row.condition, body, end);
    this.label(body);
    this.block(row.body, { end });
    this.jump(head);
    this.label(end);
  }
  block(rows, loop) {
    for (const [i, row] of rows.entries()) {
      const next = rows[i + 1];
      switch (row.kind) {
        case 'if':
          this.conditional(row, next?.kind === 'else' ? next : null, loop);
          break;
        case 'else':
          break;
        case 'while':
          this.loop(row);
          break;
        case 'break-loop':
          this.jump(loop.end);
          break;
        case 'continue-loop':
          throw new Error('Range update required before continue');
        case 'return-value':
          this.returnValue(row.value);
          this.terminated = true;
          break;
        default:
          this.statement(row);
      }
      if (this.terminated) {
        break;
      }
    }
  }
}

function machineBindings(rows, program, scope) {
  // Radix helpers have their own parameter names. Resolve shadowing before
  // inferring the types of the helper and its callers together.
  const bind =
    program !== rows || rows.some(([, , a]) => a.name?.[0] === 'literal-name');
  const resolved = bind ? scope(program) : rows;
  const arrays = resolveEmptyArrays(
    typedAppends(
      expandActions(entryBody(typedCallbacks(resolved)), scope),
      'machine'
    )
  );
  const expanded = expandSteps(
    scope === scopedLocals ? scope(arrays) : arrays,
    'machine'
  );
  return { expanded, type: infer(expanded, 'machine') };
}

export function machineProgram(rows, Procedure) {
  const program = proofRadix(rows);
  let bindings;
  try {
    bindings = machineBindings(rows, program, scopedRows);
  } catch (error) {
    if (!(error instanceof BindingConflict)) {
      throw error;
    }
    // A local in a different procedure or a loop counter can reuse
    // a spelling without sharing the type or slot of the outer local.
    bindings = machineBindings(rows, program, scopedLocals);
  }
  const { expanded, type } = bindings;
  const module = {
    type,
    texts: new Map(),
    imports: new Set(),
  };
  const root = recipeTree(expanded);
  const main = root.filter((item) => !isFunction(item));
  const functions = [...root.filter(isFunction), null].map((fn) => {
    const params = fn?.parameters?.[1] ?? [];
    const proc = new Procedure(module, params, fn ? id(fn.name) : 'main');
    proc.block(fn ? fn.body : main);
    return proc.source(fn, params);
  });
  return { module, functions };
}
