// The version-1 binary encoding described by the WebAssembly core spec.
import {
  integer,
  maxWasmStaticTextBytes,
  program,
  wasmMemoryText,
  wasmPageBytes,
} from './machine-reader-shared.js';
import { WasmMemoryAccess } from './machine-reader-wasm-memory.js';

const maxItems = 256;
const maxInstructions = 512;
const maxControlDepth = 64;
const maxBytes = 4 * 1024 * 1024;
const maxMemoryPages = 65_536;
const decoder = new globalThis.TextDecoder('utf-8', {
  fatal: true,
  ignoreBOM: true,
});
const arithmetic = new Map([
  [0x7c, 'add'],
  [0x7d, 'subtract'],
  [0x7e, 'multiply'],
  [0x7f, 'divide'],
  [0x81, 'remainder'],
]);
const i64 = 0x7e;
const i32 = 0x7f;
const integerValue = 'integer';
const i32Value = 'i32 integer';
const textValue = 'text';

const hostImports = new Map([
  ['print_integer', { instruction: ['print-integer'], params: [i64] }],
  ['print_newline', { instruction: ['print-newline'], params: [] }],
  ['print_text', { instruction: ['print-text'], params: [i32, i32] }],
  [
    'text_value',
    { instruction: ['text-value'], params: [i32, i32], result: textValue },
  ],
  [
    'print_text_value',
    { instruction: ['print-text-value'], params: [i64], expects: textValue },
  ],
  [
    'read_line',
    { instruction: ['host-io', 'read_line'], params: [], result: textValue },
  ],
  [
    'read_file',
    {
      instruction: ['host-io', 'read_file'],
      params: [i64],
      expects: textValue,
      result: textValue,
    },
  ],
  [
    'write_file',
    {
      instruction: ['host-io', 'write_file'],
      params: [i64, i64],
      expects: textValue,
      result: integerValue,
    },
  ],
  [
    'join_text',
    {
      instruction: ['host-io', 'join_text'],
      params: [i64, i64],
      expects: textValue,
      result: textValue,
    },
  ],
  [
    'show_integer',
    {
      instruction: ['host-io', 'show_integer'],
      params: [i64],
      result: textValue,
    },
  ],
]);
const narrowPrint = {
  instruction: ['print-integer'],
  params: [i32],
  expects: i32Value,
};

class BinaryReader {
  constructor(source, start = 0, end = source.length) {
    this.source = source;
    this.offset = start;
    this.end = end;
  }

  error(message) {
    return new Error(
      `Cannot read WebAssembly at byte ${this.offset}: ${message}`
    );
  }

  byte() {
    if (this.offset >= this.end) {
      throw this.error('unexpected end of input');
    }
    return this.source[this.offset++];
  }

  takeIf(value) {
    if (this.offset < this.end && this.source[this.offset] === value) {
      this.offset += 1;
      return true;
    }
    return false;
  }

  leb(bits, signed = false) {
    let value = 0n;
    for (let shift = 0; shift < bits; shift += 7) {
      const byte = this.byte();
      value |= BigInt(byte & 0x7f) << BigInt(shift);
      if ((byte & 0x80) === 0) {
        if (signed && byte & 0x40) {
          value -= 1n << BigInt(shift + 7);
        }
        const bounded = signed
          ? BigInt.asIntN(bits, value)
          : BigInt.asUintN(bits, value);
        if (value !== bounded) {
          break;
        }
        return value;
      }
    }
    throw this.error(
      `invalid ${signed ? 'signed' : 'unsigned'} LEB128 integer`
    );
  }

  uint() {
    return Number(this.leb(32));
  }

  address() {
    return Number(BigInt.asUintN(32, this.leb(32, true)));
  }

  expect(value, message) {
    if (this.byte() !== value) {
      throw this.error(message);
    }
  }

  vector(read) {
    const count = this.uint();
    if (count > maxItems || count > this.end - this.offset) {
      throw this.error('invalid or unsupported vector length');
    }
    return Array.from({ length: count }, read);
  }

  slice() {
    const length = this.uint();
    const end = this.offset + length;
    if (end > this.end) {
      throw this.error('truncated length-delimited field');
    }
    const reader = new BinaryReader(this.source, this.offset, end);
    this.offset = end;
    return reader;
  }

  name() {
    const field = this.slice();
    try {
      return decoder.decode(this.source.subarray(field.offset, field.end));
    } catch {
      throw field.error('invalid UTF-8 name');
    }
  }

  finish() {
    if (this.offset !== this.end) {
      throw this.error('unexpected bytes after the declared contents');
    }
  }
}

function sections(reader) {
  const result = new Map();
  let previous = 0;
  while (reader.offset < reader.end) {
    const id = reader.byte();
    const content = reader.slice();
    if (id === 0) {
      content.name();
      continue;
    }
    if (id <= previous || ![1, 2, 3, 4, 5, 6, 7, 10, 11].includes(id)) {
      throw content.error(`unsupported or out-of-order section ${id}`);
    }
    result.set(id, content);
    previous = id;
  }
  return result;
}

function readVector(reader, read) {
  if (!reader) {
    return [];
  }
  const values = reader.vector(() => read(reader));
  reader.finish();
  return values;
}

function readType(reader) {
  reader.expect(0x60, 'expected a function type');
  const parameters = reader.vector(() => reader.byte());
  const results = reader.vector(() =>
    reader.expect(i64, 'only i64 results are supported')
  ).length;
  if (results > 1) {
    throw reader.error('multiple function results are unsupported');
  }
  if (
    !parameters.every((type) => type === i64) &&
    !(parameters.length <= 2 && parameters.every((type) => type === i32))
  ) {
    throw reader.error('unsupported function parameter types');
  }
  return { params: parameters.length, parameters, results };
}

function signature(reader, types) {
  const type = types[reader.uint()];
  if (!type) {
    throw reader.error('unknown function type');
  }
  return type;
}

function readImport(reader, types) {
  const module = reader.name();
  const field = reader.name();
  reader.expect(0, 'only function imports are supported');
  const type = signature(reader, types);
  const host =
    field === 'print_integer' && type.parameters[0] === i32
      ? narrowPrint
      : hostImports.get(field);
  if (
    module !== 'env' ||
    !host ||
    type.results !== Number(Boolean(host.result)) ||
    type.params !== host.params.length ||
    !type.parameters.every(
      (parameter, index) => parameter === host.params[index]
    )
  ) {
    throw reader.error(`unsupported function import ${module}.${field}`);
  }
  const { instruction, expects, result } = host;
  return { ...type, instruction, expects, result };
}

function readTable(reader) {
  reader.expect(0x70, 'only funcref tables are supported');
  const limits = reader.byte();
  if (limits !== 0 && limits !== 1) {
    throw reader.error('only 32-bit table limits are supported');
  }
  const minimum = reader.uint();
  if (limits === 1 && reader.uint() < minimum) {
    throw reader.error('invalid table limits');
  }
  if (minimum > maxItems) {
    throw reader.error('table exceeds the supported initial size');
  }
}

function readMemory(reader) {
  const limits = reader.byte();
  if (limits !== 0 && limits !== 1) {
    throw reader.error('only 32-bit unshared memory is supported');
  }
  const minimum = reader.uint();
  const maximum = limits === 1 ? reader.uint() : maxMemoryPages;
  if (minimum > maximum || maximum > maxMemoryPages) {
    throw reader.error('invalid memory limits');
  }
  return minimum * wasmPageBytes;
}

function readGlobal(reader) {
  const type = reader.byte();
  const mutable = reader.byte();
  if ((type !== 0x7f && type !== 0x7e) || mutable > 1) {
    throw reader.error(
      'only i32 and i64 globals with valid mutability are supported'
    );
  }
  const i64 = type === 0x7e;
  reader.expect(
    i64 ? 0x42 : 0x41,
    'expected a matching integer constant global initializer'
  );
  const initial = reader.leb(i64 ? 64 : 32, true);
  reader.expect(0x0b, 'unexpected instruction in global initializer');
  // Only private immutable i64 reads can be lifted to a constant.
  return i64 && mutable === 0 ? initial : null;
}

function readGlobalValue(reader, globals) {
  const index = reader.uint();
  if (index >= globals.length) {
    throw reader.error('unknown global index');
  }
  const value = globals[index];
  if (value === null) {
    throw reader.error('only immutable i64 globals can be read');
  }
  return integer(value);
}

function readData(reader, memoryBytes) {
  const mode = reader.uint();
  if (mode !== 0 && (mode !== 2 || reader.uint() !== 0)) {
    throw reader.error('only active data segments for memory 0 are supported');
  }
  reader.expect(0x41, 'expected a constant data segment offset');
  const start = reader.address();
  reader.expect(0x0b, 'unexpected instruction in data segment offset');
  const data = reader.slice();
  const bytes = data.source.subarray(data.offset, data.end);
  if (memoryBytes === undefined || start + bytes.length > memoryBytes) {
    throw data.error('data segment is outside the initial memory');
  }
  return { start, bytes };
}

const isStaticText = (target) =>
  ['print-text', 'text-value'].includes(target?.instruction?.[0]);

function staticText(reader, address, callable, memory) {
  const lookahead = new BinaryReader(reader.source, reader.offset, reader.end);
  if (!lookahead.takeIf(0x41)) {
    return undefined;
  }
  const length = lookahead.address();
  if (!lookahead.takeIf(0x10)) {
    return undefined;
  }
  const target = callable[lookahead.uint()];
  if (!isStaticText(target)) {
    return undefined;
  }
  reader.offset = lookahead.offset;
  const offset = Number(BigInt.asUintN(32, address));
  const end = offset + length;
  if (!memory.exported || offset > 0x7fffffff || end > memory.size) {
    throw reader.error(
      `${target.instruction[0].replaceAll('-', '_')} range is outside exported memory`
    );
  }
  if (length > memory.remainingTextBytes) {
    throw reader.error('static text exceeds the supported total size');
  }
  memory.remainingTextBytes -= length;
  return [
    [target.instruction[0], wasmMemoryText(memory.data, offset, length)],
    0,
    target.result,
  ];
}

function freshName(base, used) {
  let name = base;
  while (used.has(name)) {
    name += '_private';
  }
  used.add(name);
  return name;
}

function exportNames(reader, imports, functions, memory) {
  const names = new Map();
  const seen = new Set();
  readVector(reader, (entry) => {
    const name = entry.name();
    const kind = entry.byte();
    const exportedIndex = entry.uint();
    if (kind === 2) {
      if (
        name !== 'memory' ||
        exportedIndex !== 0 ||
        memory.size === undefined ||
        seen.has(name)
      ) {
        throw entry.error(`unsupported or duplicate memory export ${name}`);
      }
      seen.add(name);
      memory.exported = true;
      return;
    }
    if (kind !== 0) {
      throw entry.error('only function and memory exports are supported');
    }
    const index = exportedIndex - imports.length;
    if (
      index < 0 ||
      index >= functions.length ||
      !/^[a-z][a-z0-9]*(?:_[a-z][a-z0-9]*)*$/u.test(name) ||
      names.has(index) ||
      seen.has(name)
    ) {
      throw entry.error(`unsupported or duplicate export ${name}`);
    }
    names.set(index, name);
    seen.add(name);
  });
  if (!seen.has('main')) {
    throw new Error('WebAssembly module must export main');
  }
  return functions.map((type, index) => ({
    ...type,
    name: names.get(index) ?? freshName(`wasm_internal${index}`, seen),
  }));
}

function readCall(reader, callable) {
  const target = callable[reader.uint()];
  if (!target || target.name === 'main' || isStaticText(target)) {
    throw reader.error('unsupported call target');
  }
  const instruction = target.instruction ?? [
    'call',
    target.name,
    target.params,
  ];
  const result = target.results ? (target.result ?? integerValue) : undefined;
  return [instruction, target.params, result, target.expects];
}

function readOperation(reader, opcode, values, context, memoryAccess) {
  const { callable, memory, globals } = context;
  if (opcode === 0x41) {
    const value = reader.leb(32, true);
    return (
      staticText(reader, value, callable, memory) ?? [
        ['push', Number(value)],
        0,
        i32Value,
      ]
    );
  }
  if (opcode === 0x42) {
    return [['push', integer(reader.leb(64, true))], 0, integerValue];
  }
  if ([0x20, 0x21, 0x22].includes(opcode)) {
    const index = reader.uint();
    if (index >= values.locals.length) {
      throw reader.error('unknown local index');
    }
    return opcode === 0x20
      ? [['load', index], 0, (values.locals[index] ??= integerValue)]
      : [['store', index], 1, undefined, null];
  }
  if (opcode === 0x23) {
    return [['push', readGlobalValue(reader, globals)], 0, integerValue];
  }
  if (opcode === 0x10) {
    return readCall(reader, callable);
  }
  if (opcode === 0x1a) {
    return [['pop'], 1, undefined, null];
  }
  if (opcode === 0x28 || opcode === 0x36) {
    return memoryAccess.operation(reader, opcode, i32Value);
  }
  return readArithmeticOperation(reader, opcode, context);
}

function readArithmeticOperation(
  reader,
  opcode,
  { i32Procedures, usedFunctions }
) {
  if (opcode === 0x6a || i32Comparisons.has(opcode)) {
    let helper = i32Procedures.get(opcode);
    if (!helper) {
      helper =
        opcode === 0x6a
          ? i32AddProcedure(freshName('wasm_i32_add', usedFunctions))
          : i32ComparisonProcedure(i32Comparisons.get(opcode), usedFunctions);
      i32Procedures.set(opcode, helper);
    }
    const { name, parameterCount } = helper;
    return [['call', name, parameterCount], parameterCount, i32Value, i32Value];
  }
  if (arithmetic.has(opcode)) {
    return [['arithmetic', arithmetic.get(opcode)], 2, integerValue];
  }
  throw reader.error(`unsupported opcode 0x${opcode.toString(16)}`);
}

// Comparison jumps take the inverse of the predicate that returns one.
const i32Comparisons = new Map([
  [0x45, ['eqz', 'notEqual']],
  [0x46, ['eq', 'notEqual']],
  [0x47, ['ne', 'equal']],
  [0x48, ['lt_s', 'greaterOrEqual']],
  [0x49, ['lt_u', 'greaterOrEqual', false]],
  [0x4a, ['gt_s', 'lessOrEqual']],
  [0x4b, ['gt_u', 'lessOrEqual', true]],
  [0x4c, ['le_s', 'greater']],
  [0x4d, ['le_u', 'greater', false]],
  [0x4e, ['ge_s', 'less']],
  [0x4f, ['ge_u', 'less', true]],
]);

function finishComparison(code, label, result) {
  code.push(
    ['push', Number(result)],
    ['return'],
    ['jump', `${label}_done`],
    ['label', label],
    ['label', `${label}_done`]
  );
}

function i32ComparisonProcedure([suffix, inverse, unsignedCrossSign], used) {
  const name = freshName(`wasm_i32_${suffix}`, used);
  const unary = suffix === 'eqz';
  const code = [];
  if (unsignedCrossSign !== undefined) {
    // Same-sign operands have the same ordering as signed i32. Across signs,
    // a negative operand represents an unsigned value at least 2^31.
    for (const [label, first, second, result] of [
      ['negative_first', 'greaterOrEqual', 'less', unsignedCrossSign],
      ['negative_second', 'less', 'greaterOrEqual', !unsignedCrossSign],
    ]) {
      code.push(
        ['load', 0],
        ['push', 0],
        ['compare-jump', first, label],
        ['load', 1],
        ['push', 0],
        ['compare-jump', second, label]
      );
      finishComparison(code, label, result);
    }
  }
  code.push(['load', 0], unary ? ['push', 0] : ['load', 1], [
    'compare-jump',
    inverse,
    'compare_false',
  ]);
  finishComparison(code, 'compare_false', true);
  code.push(['push', 0], ['return']);
  return i32Procedure(name, unary ? ['first'] : ['first', 'second'], code);
}

// Test for each wrap without computing a signed sum outside the i32 range.
function i32AddProcedure(name) {
  const code = [];
  for (const [direction, limit, otherLimit, offset, sign, noWrap] of [
    ['positive', 2147483647, -2147483648, -1, 'less', 'lessOrEqual'],
    [
      'negative',
      -2147483648,
      2147483647,
      1,
      'greaterOrEqual',
      'greaterOrEqual',
    ],
  ]) {
    const next = `after_${direction}`;
    const gap = [
      ['push', limit],
      ['load', 1],
      ['arithmetic', 'subtract'],
    ];
    code.push(
      ['load', 1],
      ['push', 0],
      ['compare-jump', sign, next],
      ['load', 0],
      ...gap,
      ['compare-jump', noWrap, next],
      ['load', 0],
      ...gap,
      ['arithmetic', 'subtract'],
      ['push', offset],
      ['arithmetic', 'add'],
      ['push', otherLimit],
      ['arithmetic', 'add'],
      ['return'],
      ['jump', `${next}_done`],
      ['label', next],
      ['label', `${next}_done`]
    );
  }
  code.push(['load', 0], ['load', 1], ['arithmetic', 'add'], ['return']);
  return i32Procedure(name, ['first', 'second'], code);
}

function i32Procedure(name, slotNames, code) {
  return {
    name,
    parameterCount: slotNames.length,
    slotNames,
    returns: true,
    comments: [],
    code,
  };
}

class BodyValues {
  constructor(locals) {
    this.stack = [];
    this.locals = locals;
  }

  apply(
    reader,
    [instruction, consumed, result, expects = integerValue],
    nested
  ) {
    if (this.stack.length < consumed) {
      throw reader.error('instruction stack underflow');
    }
    const popped = this.stack.splice(this.stack.length - consumed, consumed);
    if (expects && popped.some((kind) => kind !== expects)) {
      throw reader.error(
        `expected ${expects} operands on the instruction stack`
      );
    }
    if (instruction[0] === 'store') {
      const index = instruction[1];
      const current = this.locals[index];
      if (
        (current && current !== popped[0]) ||
        (!current && popped[0] === i32Value)
      ) {
        throw reader.error('unsupported reinterpretation of a local value');
      }
      if (nested && !current && popped[0] === textValue) {
        throw reader.error(
          'text local must be initialized before a block or loop'
        );
      }
      this.locals[index] = popped[0];
    }
    if (result) {
      this.stack.push(result);
    }
  }

  initializers(params) {
    // Text locals are first assigned tracked handles. Numeric locals start at zero.
    const code = [];
    for (let index = params; index < this.locals.length; index += 1) {
      if (this.locals[index] !== textValue) {
        code.push(['push', 0], ['store', index]);
      }
    }
    return code;
  }
}

// Render empty-signature WebAssembly frames using the machine's standard
// while and if shapes. A loop's trailing br_if sets its next-entry guard.
class StructuredControl {
  constructor(reader, values, code, newSlot) {
    this.reader = reader;
    this.values = values;
    this.code = code;
    this.newSlot = newSlot;
    this.frames = [];
    this.depth = 0;
  }

  emptyStack() {
    if (this.values.stack.length) {
      throw this.reader.error(
        'structured control requires an empty operand stack'
      );
    }
  }

  open(opcode, step) {
    this.reader.expect(
      0x40,
      'only empty block and loop signatures are supported'
    );
    this.emptyStack();
    this.enter();
    if (opcode === 0x02) {
      this.frames.push({ exits: [] });
      return;
    }
    const guard = this.newSlot(`wasm_loop_guard${step}`);
    const top = `wasm_loop_top${step}`;
    const exit = `wasm_loop_exit${step}`;
    this.code.push(
      ['push', 1],
      ['store', guard],
      ['label', top],
      ['load', guard],
      ['push', 0],
      ['compare-jump', 'equal', exit]
    );
    this.frames.push({ guard, top, exit, repeats: false });
  }

  branch(frame, step) {
    if (this.reader.uint() !== 0 || !frame) {
      throw this.reader.error(
        'only branches to the innermost block or loop are supported'
      );
    }
    if (this.values.stack.pop() !== i32Value) {
      throw this.reader.error('br_if requires an i32 operand');
    }
    this.emptyStack();
    if (frame.exits) {
      this.enter();
      frame.exits.push(step);
      this.code.push(
        ['push', 0],
        ['compare-jump', 'notEqual', `wasm_block_skip${step}`]
      );
    } else {
      if (
        this.reader.offset === this.reader.end ||
        this.reader.source[this.reader.offset] !== 0x0b
      ) {
        throw this.reader.error('a loop branch must precede its end');
      }
      this.code.push(['store', frame.guard]);
      frame.repeats = true;
    }
  }

  close(frame) {
    this.emptyStack();
    this.frames.pop();
    this.depth -= 1 + (frame.exits?.length ?? 0);
    if (frame.exits) {
      for (const step of frame.exits.reverse()) {
        const done = `wasm_block_end${step}`;
        this.code.push(
          ['jump', done],
          ['label', `wasm_block_skip${step}`],
          ['label', done]
        );
      }
    } else {
      if (!frame.repeats) {
        this.code.push(['push', 0], ['store', frame.guard]);
      }
      this.code.push(['jump', frame.top], ['label', frame.exit]);
    }
  }

  enter() {
    if (this.depth === maxControlDepth) {
      throw this.reader.error(
        'structured control exceeds the supported nesting depth'
      );
    }
    this.depth += 1;
  }

  read(opcode, step) {
    const frame = this.frames.at(-1);
    if (opcode === 0x02 || opcode === 0x03) {
      this.open(opcode, step);
    } else if (opcode === 0x0d) {
      this.branch(frame, step);
    } else if (opcode === 0x0b && frame) {
      this.close(frame);
    } else {
      return false;
    }
    return true;
  }
}

function localSlots(reader, params) {
  const groups = reader.vector(() => {
    const count = reader.uint();
    const width = reader.byte();
    if (width !== i64 && width !== i32) {
      throw reader.error('only i32 and i64 locals are supported');
    }
    if (count > maxItems) {
      throw reader.error('too many local slots');
    }
    return { count, kind: width === i32 ? i32Value : undefined };
  });
  const slotCount = params + groups.reduce((sum, { count }) => sum + count, 0);
  if (slotCount > maxItems) {
    throw reader.error('too many local slots');
  }
  const locals = Array(params).fill(integerValue);
  for (const { count, kind } of groups) {
    locals.push(...Array(count).fill(kind));
  }
  return locals;
}

function readBody(reader, type, context) {
  const { params, name, results } = type;
  if (name === 'main' && (params !== 0 || results !== 0)) {
    throw reader.error('main must have no parameters or results');
  }
  const locals = localSlots(reader, params);
  const used = new Set(context.functionNames);
  const slotNames = Array.from({ length: locals.length }, (_, i) =>
    freshName(`wasm_local${i}`, used)
  );
  const code = [];
  const values = new BodyValues(locals);
  const newSlot = (base) => slotNames.push(freshName(base, used)) - 1;
  const memoryAccess = new WasmMemoryAccess(
    context.memory,
    name === 'main' && !context.callable.some(isStaticText),
    newSlot,
    (base) => freshName(base, context.usedFunctions)
  );
  const control = new StructuredControl(reader, values, code, newSlot);
  const append = (operation, step) => {
    values.apply(reader, operation, control.frames.length !== 0);
    const [instruction, , produced, , prefix = []] = operation;
    code.push(...prefix, instruction);
    if (instruction[0] === 'host-io' && instruction[1] === 'write_file') {
      // Emit the effect here. The native host returns the numeric constant zero.
      code.push(['pop']);
      if (reader.offset < reader.end && reader.source[reader.offset] === 0x1a) {
        reader.byte();
        values.stack.pop();
      } else {
        code.push(['push', 0]);
      }
    } else if (produced && !['push', 'text-value'].includes(instruction[0])) {
      // Materialize values that can change, call another function or trap.
      const slot = newSlot(`wasm_value${step}`);
      code.push(['store', slot], ['load', slot]);
    }
  };
  for (let step = 0; step < maxInstructions; step += 1) {
    const opcode = reader.byte();
    if (control.read(opcode, step)) {
      continue;
    }
    if (opcode === 0x0f || opcode === 0x0b) {
      if (opcode === 0x0f) {
        if (control.frames.length) {
          throw reader.error(
            'return from inside a block or loop is unsupported'
          );
        }
        reader.expect(0x0b, 'unsupported instructions after return');
      }
      reader.finish();
      if (
        values.stack.length !== results ||
        values.stack.some((kind) => kind !== integerValue)
      ) {
        throw reader.error('unexpected values on the function stack');
      }
      code.push([results ? 'return' : 'return-nothing']);
      context.memoryProcedures.push(...memoryAccess.helpers());
      return {
        name,
        parameterCount: params,
        slotNames,
        slotTypes: memoryAccess.slotTypes(),
        returns: !!results,
        comments: [],
        code: [
          ...values.initializers(params),
          ...memoryAccess.initializers(),
          ...code,
        ],
      };
    }
    const operation = readOperation(
      reader,
      opcode,
      values,
      context,
      memoryAccess
    );
    append(operation, step);
    if (opcode === 0x22) {
      // local.tee writes the local and keeps that value on the operand stack.
      const [, slot] = operation[0];
      append([['load', slot], 0, values.locals[slot]], step);
    }
  }
  throw reader.error('too many instructions in a function');
}

export function readWasmBinary(source) {
  const reader = new BinaryReader(source);
  if (source.length > maxBytes) {
    throw reader.error('module exceeds the supported size');
  }
  for (const byte of [0, 0x61, 0x73, 0x6d, 1, 0, 0, 0]) {
    reader.expect(byte, 'expected WebAssembly binary version 1');
  }
  const parts = sections(reader);
  const types = readVector(parts.get(1), readType);
  const imports = readVector(parts.get(2), (item) => readImport(item, types));
  const functions = readVector(parts.get(3), (item) => {
    const type = signature(item, types);
    if (type.parameters.some((parameter) => parameter !== 0x7e)) {
      throw item.error(
        'only i64 parameters are supported in defined functions'
      );
    }
    return type;
  });
  // The supported imports, exports, sections and opcodes cannot expose or
  // access a table. Validate its declaration without materializing it.
  readVector(parts.get(4), readTable);
  const memories = readVector(parts.get(5), readMemory);
  if (memories.length > 1) {
    throw reader.error('only one memory is supported');
  }
  const memory = {
    size: memories[0],
    exported: false,
    remainingTextBytes: maxWasmStaticTextBytes,
    data: readVector(parts.get(11), (item) => readData(item, memories[0])),
  };
  const named = exportNames(parts.get(7), imports, functions, memory);
  const functionNames = named.map(({ name }) => name);
  const context = {
    callable: [...imports, ...named],
    functionNames,
    memory,
    globals: readVector(parts.get(6), readGlobal),
    i32Procedures: new Map(),
    memoryProcedures: [],
    usedFunctions: new Set(functionNames),
  };
  const bodies = readVector(parts.get(10), (item) => item.slice());
  if (named.length !== bodies.length) {
    throw reader.error('function and code counts differ');
  }
  const procedures = bodies.map((body, index) =>
    readBody(body, named[index], context)
  );
  procedures.push(
    ...context.i32Procedures.values(),
    ...context.memoryProcedures
  );
  return program([], procedures);
}
