// The version-1 binary encoding described by the WebAssembly core spec.
import {
  i32AddProcedure,
  i32SubtractProcedure,
  integer,
  maxWasmStaticTextBytes,
  program,
  signedRemainderProcedure,
  wasmMemoryText,
  wasmPageBytes,
} from './machine-reader-shared.js';
import {
  i32AndProcedure,
  i32MultiplyProcedure,
  i32Procedure,
} from './machine-reader-i32.js';
import {
  validateWasmMemory,
  WasmMemoryAccess,
} from './machine-reader-wasm-memory.js';
import { machineTextLengths } from './machine-io.js';
import { wasmLoopAcrossIfs } from './machine-reader-wasm-control.js';
import { WasmDispatch } from './machine-reader-wasm-dispatch.js';
import { wasmTextSignatureMarker } from './machine-wasm-abi.js';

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
const f64 = 0x7c;
const integerValue = 'integer';
const i32Value = 'i32 integer';
const realValue = 'real';
const textValue = 'text';
const fileBytesValue = 'file bytes';

const isHandle = (kind) => kind === textValue || kind === fileBytesValue;

const hostImports = new Map([
  ['print_integer', { instruction: ['print-integer'], params: [integerValue] }],
  [
    'print_real',
    { instruction: ['print-real'], params: [realValue], expects: realValue },
  ],
  ['print_newline', { instruction: ['print-newline'], params: [] }],
  ['print_text', { instruction: ['print-text'], params: [i32Value, i32Value] }],
  [
    'text_value',
    {
      instruction: ['text-value'],
      params: [i32Value, i32Value],
      result: textValue,
    },
  ],
  [
    'print_text_value',
    {
      instruction: ['print-text-value'],
      params: [integerValue],
      expects: textValue,
    },
  ],
  [
    'read_line',
    { instruction: ['host-io', 'read_line'], params: [], result: textValue },
  ],
  [
    'read_file',
    {
      instruction: ['host-io', 'read_file'],
      params: [integerValue],
      expects: textValue,
      result: textValue,
    },
  ],
  [
    'write_file',
    {
      instruction: ['host-io', 'write_file'],
      params: [integerValue, integerValue],
      expects: textValue,
      result: integerValue,
    },
  ],
  [
    'read_file_bytes',
    {
      instruction: ['host-io', 'read_file_bytes'],
      params: [integerValue],
      expects: textValue,
      result: fileBytesValue,
    },
  ],
  [
    'write_file_bytes',
    {
      instruction: ['host-io', 'write_file_bytes'],
      params: [integerValue, integerValue],
      expects: [textValue, fileBytesValue],
      result: integerValue,
    },
  ],
  [
    'join_text',
    {
      instruction: ['host-io', 'join_text'],
      params: [integerValue, integerValue],
      expects: textValue,
      result: textValue,
    },
  ],
  ...[
    ['show_integer', integerValue, textValue],
    ['random_below', integerValue, integerValue],
    ...[...machineTextLengths.keys()].map((name) => [
      name,
      textValue,
      integerValue,
    ]),
  ].map(([name, expects, result]) => [
    name,
    {
      instruction: ['host-io', name],
      params: [integerValue],
      expects,
      result,
    },
  ]),
  [
    'text_scalar_at',
    {
      instruction: ['host-io', 'text_scalar_at'],
      params: [integerValue, integerValue],
      expects: [textValue, integerValue],
      result: textValue,
    },
  ],
  [
    'text_scalar_compare',
    {
      instruction: ['host-io', 'text_scalar_compare'],
      params: [integerValue, integerValue],
      expects: textValue,
      result: integerValue,
    },
  ],
]);
const narrowPrint = {
  instruction: ['print-integer'],
  params: [i32Value],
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

  fork() {
    return new BinaryReader(this.source, this.offset, this.end);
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

  real() {
    if (this.end - this.offset < 8) {
      throw this.error('truncated f64 constant');
    }
    const view = new DataView(
      this.source.buffer,
      this.source.byteOffset + this.offset,
      8
    );
    this.offset += 8;
    const value = view.getFloat64(0, true);
    if (!Number.isFinite(value)) {
      throw this.error('non-finite f64 constant is unsupported');
    }
    return value;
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

function readNumericType(reader, message, allowReal = true) {
  switch (reader.byte()) {
    case i32:
      return i32Value;
    case i64:
      return integerValue;
    case f64:
      if (allowReal) {
        return realValue;
      }
      break;
  }
  throw reader.error(message);
}

function readType(reader) {
  reader.expect(0x60, 'expected a function type');
  const params = reader.vector(() =>
    readNumericType(reader, 'unsupported function parameter types')
  );
  const results = reader.vector(() =>
    readNumericType(reader, 'only i32, i64 and f64 results are supported')
  );
  if (results.length > 1) {
    throw reader.error('multiple function results are unsupported');
  }
  return { params, result: results[0] };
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
    field === 'print_integer' && type.params[0] === i32Value
      ? narrowPrint
      : hostImports.get(field);
  if (
    module !== 'env' ||
    !host ||
    type.result !== (host.result ? integerValue : undefined) ||
    type.params.length !== host.params.length ||
    !type.params.every((parameter, index) => parameter === host.params[index])
  ) {
    throw reader.error(`unsupported function import ${module}.${field}`);
  }
  return host;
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
  const kind = readNumericType(
    reader,
    'only i32 and i64 globals are supported',
    false
  );
  const mutable = reader.byte();
  if (mutable > 1) {
    throw reader.error('invalid global mutability');
  }
  const wide = kind === integerValue;
  reader.expect(
    wide ? 0x42 : 0x41,
    'expected a matching integer constant global initializer'
  );
  const initial = reader.leb(wide ? 64 : 32, true);
  reader.expect(0x0b, 'unexpected instruction in global initializer');
  return { kind, mutable: mutable === 1, initial };
}

function globalAddress(slot, index) {
  return [['load', slot], ['push', index], ['element-index']];
}

function globalInitializers(globals, slot) {
  const code = [
    ['push', globals.length],
    ['push', 0],
    ['new-array'],
    ['store', slot],
  ];
  for (const [index, global] of globals.entries()) {
    if (global.mutable) {
      code.push(
        ...globalAddress(slot, index),
        ['push', integer(global.initial)],
        ['store-element']
      );
    }
  }
  return code;
}

function readGlobalOperation(reader, opcode, globals, globalSlot, newSlot) {
  const index = reader.uint();
  const global = globals[index];
  if (!global) {
    throw reader.error('unknown global index');
  }
  const { kind, mutable, initial } = global;
  const loading = opcode === 0x23;
  if (!mutable) {
    if (!loading) {
      throw reader.error('cannot write an immutable global');
    }
    return [['push', integer(initial)], 0, kind];
  }
  if (globalSlot === undefined) {
    throw reader.error(
      'shared mutable globals require main as the only function export'
    );
  }
  const address = globalAddress(globalSlot, index);
  if (loading) {
    return [['load-element'], 0, kind, null, address];
  }
  const saved = newSlot('wasm_global_value');
  return [
    ['store-element'],
    1,
    undefined,
    kind,
    [['store', saved], ...address, ['load', saved]],
  ];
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

function staticText(reader, address, { callable, memory, shareMemory }) {
  if (shareMemory) {
    return undefined;
  }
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
    exported: names.has(index),
    name: names.get(index) ?? freshName(`wasm_internal${index}`, seen),
  }));
}

function readCall(reader, context, { stack, stateSlots, memorySlot }) {
  const { callable, memory } = context;
  const target = callable[reader.uint()];
  if (!target || target.name === 'main') {
    throw reader.error('unsupported call target');
  }
  const { instruction, params, result, expects } = target;
  if (isStaticText(target)) {
    if (!memory.exported) {
      throw reader.error('text import needs exported memory');
    }
    if (memorySlot === undefined) {
      requireSharedMemory(reader, context);
    }
    const decode = ['host-io', 'decode_utf8_slice'];
    const prefix = [['load', memorySlot]];
    if (result === textValue) {
      return [decode, params.length, result, i32Value, prefix];
    }
    return [
      ['print-text-value'],
      params.length,
      undefined,
      i32Value,
      [...prefix, decode],
    ];
  }
  if (instruction) {
    return [instruction, params.length, result, expects];
  }
  const start = stack.length - params.length;
  if (
    start >= 0 &&
    params.some((kind, index) => kind !== stack[start + index])
  ) {
    throw reader.error('operand types do not match function parameters');
  }
  return [
    ['call', target.name, params.length + stateSlots.length],
    params.length,
    result,
    null,
    stateSlots.map((slot) => ['load', slot]),
  ];
}

function readOperation(reader, opcode, values, context, memoryAccess, newSlot) {
  const { globals } = context;
  if (opcode === 0x41) {
    const value = reader.leb(32, true);
    return (
      staticText(reader, value, context) ?? [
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
    const index = values.localIndex(reader.uint());
    if (index >= values.locals.length) {
      throw reader.error('unknown local index');
    }
    return opcode === 0x20
      ? [['load', index], 0, (values.locals[index] ??= integerValue)]
      : [['store', index], 1, undefined, null];
  }
  if (opcode === 0x23 || opcode === 0x24) {
    return readGlobalOperation(
      reader,
      opcode,
      globals,
      values.globalSlot,
      newSlot
    );
  }
  if (opcode === 0x10) {
    return readCall(reader, context, values);
  }
  if (opcode === 0x1a) {
    return [['pop'], 1, undefined, null];
  }
  if ([0x28, 0x2b, 0x2d, 0x36, 0x39, 0xfc].includes(opcode)) {
    return memoryAccess.operation(reader, opcode, i32Value, realValue);
  }
  return readArithmeticOperation(reader, opcode, context, values.stack);
}

const i32Arithmetic = new Map([
  [0x6a, ['add', i32AddProcedure]],
  [0x6b, ['sub', i32SubtractProcedure]],
  [0x6c, ['mul', i32MultiplyProcedure]],
  [0x6f, ['rem', signedRemainderProcedure]],
  [0x71, ['and', i32AndProcedure]],
]);

function numericHelper(opcode, procedures, used, text = false) {
  const key = text ? `text:${opcode}` : opcode;
  if (procedures.has(key)) {
    return procedures.get(key);
  }
  const arithmetic = i32Arithmetic.get(opcode);
  let helper;
  if (arithmetic) {
    const [suffix, build] = arithmetic;
    const name = freshName(`wasm_i32_${suffix}`, used);
    const add =
      opcode === 0x6b || opcode === 0x6c
        ? numericHelper(0x6a, procedures, used).name
        : undefined;
    helper = build(name, add);
  } else if (isF64Comparison(opcode)) {
    helper = realComparisonProcedure(realComparisons[opcode - 0x61], used);
  } else {
    const wide = isI64Comparison(opcode);
    const comparison = integerComparisons[opcode - (wide ? 0x50 : 0x45)];
    const width = text ? 'text' : wide ? 'i64' : 'i32';
    helper = integerComparisonProcedure(comparison, width, used);
    if (text) {
      helper.slotTypes = ['text', 'text'];
    }
  }
  procedures.set(key, helper);
  return helper;
}

function numericOperation(opcode, procedures, used, stack) {
  let operands = isI64Comparison(opcode) ? integerValue : i32Value;
  if (isF64Comparison(opcode)) {
    operands = realValue;
  }
  // The host gives equal text values the same handle. Ordering still
  // requires an explicit scalar comparison.
  if (
    (opcode === 0x51 || opcode === 0x52) &&
    stack.at(-2) === textValue &&
    stack.at(-1) === textValue
  ) {
    operands = textValue;
  }
  const { name, parameterCount } = numericHelper(
    opcode,
    procedures,
    used,
    operands === textValue
  );
  return [['call', name, parameterCount], parameterCount, i32Value, operands];
}

function readArithmeticOperation(
  reader,
  opcode,
  { numericProcedures, usedFunctions },
  stack
) {
  if (opcode === 0x44) {
    return [['push-real', reader.real()], 0, realValue];
  }
  if (opcode === 0x9a) {
    return [['real-negate'], 1, realValue, realValue];
  }
  if (opcode >= 0xa0 && opcode <= 0xa2) {
    const operator = ['add', 'subtract', 'multiply'][opcode - 0xa0];
    return [['real-arithmetic', operator], 2, realValue, realValue];
  }
  const integerOperation =
    i32Arithmetic.has(opcode) || (opcode >= 0x45 && opcode <= 0x5a);
  if (isF64Comparison(opcode) || integerOperation) {
    return numericOperation(opcode, numericProcedures, usedFunctions, stack);
  }
  if (arithmetic.has(opcode)) {
    return [['arithmetic', arithmetic.get(opcode)], 2, integerValue];
  }
  throw reader.error(`unsupported opcode 0x${opcode.toString(16)}`);
}

// Comparison jumps take the inverse of the predicate that returns one.
const integerComparisons = [
  ['eqz', 'notEqual'],
  ['eq', 'notEqual'],
  ['ne', 'equal'],
  ['lt_s', 'greaterOrEqual'],
  ['lt_u', 'greaterOrEqual', false],
  ['gt_s', 'lessOrEqual'],
  ['gt_u', 'lessOrEqual', true],
  ['le_s', 'greater'],
  ['le_u', 'greater', false],
  ['ge_s', 'less'],
  ['ge_u', 'less', true],
];

const isI64Comparison = (opcode) => opcode >= 0x50 && opcode <= 0x5a;

const realComparisons = [
  ['eq', 'equal'],
  ['ne', 'notEqual'],
  ['lt', 'less'],
  ['gt', 'greater'],
  ['le', 'lessOrEqual'],
  ['ge', 'greaterOrEqual'],
];

const isF64Comparison = (opcode) => opcode >= 0x61 && opcode <= 0x66;

function finishComparison(code, label, result) {
  code.push(
    ['push', Number(result)],
    ['return'],
    ['jump', `${label}_done`],
    ['label', label],
    ['label', `${label}_done`]
  );
}

function integerComparisonProcedure(
  [suffix, inverse, unsignedCrossSign],
  width,
  used
) {
  const name = freshName(`wasm_${width}_${suffix}`, used);
  const unary = suffix === 'eqz';
  const code = [];
  if (unsignedCrossSign !== undefined) {
    // Same-sign operands keep their signed order. Across signs, interpreting a
    // negative signed operand as unsigned places it above all positive ones.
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
  return i32Procedure(
    name,
    unary ? ['first'] : ['first', 'second'],
    code,
    unary ? 1 : 2
  );
}

function realComparisonProcedure([suffix, relation], used) {
  const name = freshName(`wasm_f64_${suffix}`, used);
  const code = [
    ['load', 0],
    ['load', 1],
    // Branch on a false predicate so NaN remains unordered.
    ['compare-real-jump', relation, 'compare_false', false],
  ];
  finishComparison(code, 'compare_false', true);
  code.push(['push', 0], ['return']);
  return {
    ...i32Procedure(name, ['first', 'second'], code),
    slotTypes: ['real', 'real'],
  };
}

class BodyValues {
  constructor(locals, params, globalSlot, memorySlot) {
    this.stack = [];
    this.locals = locals;
    this.params = params;
    this.globalSlot = globalSlot;
    this.memorySlot = memorySlot;
    this.stateSlots = [globalSlot, memorySlot].filter(
      (slot) => slot !== undefined
    );
  }

  localIndex(index) {
    return index >= this.params ? index + this.stateSlots.length : index;
  }

  widenSigned(reader) {
    if (this.stack.at(-1) !== i32Value) {
      throw reader.error('i64.extend_i32_s requires an i32 operand');
    }
    // Machine i32 values already use their signed representation.
    this.stack[this.stack.length - 1] = integerValue;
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
    if (expects) {
      const typed = Array.isArray(expects);
      if (
        popped.some(
          (kind, index) => kind !== (typed ? expects[index] : expects)
        )
      ) {
        const kinds = typed ? expects.join(' and ') : expects;
        throw reader.error(
          `expected ${kinds} operands on the instruction stack`
        );
      }
    }
    if (instruction[0] === 'store') {
      const index = instruction[1];
      const current = this.locals[index];
      if (
        (current && current !== popped[0]) ||
        (!current && [i32Value, realValue].includes(popped[0]))
      ) {
        throw reader.error('unsupported reinterpretation of a local value');
      }
      if (nested && !current && isHandle(popped[0])) {
        throw reader.error(
          `${popped[0]} local must be initialized before a block or loop`
        );
      }
      this.locals[index] = popped[0];
    }
    if (result) {
      this.stack.push(result);
    }
  }

  initializers(reader, firstLocal, needsZero) {
    // Handle locals are assigned before use. Numeric locals start at zero.
    const code = [];
    for (let slot = firstLocal; slot < this.locals.length; slot += 1) {
      const kind = this.locals[slot];
      if (isHandle(kind)) {
        if (needsZero?.(slot)) {
          throw reader.error('a dispatcher path reads an uninitialized handle');
        }
      } else if (!needsZero || needsZero(slot)) {
        const push = kind === realValue ? 'push-real' : 'push';
        code.push([push, 0], ['store', slot]);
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
      'only empty structured control signatures are supported'
    );
    if (opcode === 0x04 && this.values.stack.pop() !== i32Value) {
      throw this.reader.error('if requires an i32 operand');
    }
    this.emptyStack();
    this.enter();
    if (opcode === 0x02) {
      this.frames.push({ exits: [] });
      return;
    }
    if (opcode === 0x04) {
      const otherwise = `wasm_if_else${step}`;
      const done = `wasm_if_end${step}`;
      this.code.push(['push', 0], ['compare-jump', 'equal', otherwise]);
      this.frames.push({ otherwise, done, hasElse: false });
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
    const depth = this.reader.uint();
    const outer = this.frames.at(-2);
    if (depth === 1 && frame?.top && outer?.exits && !frame.breakAt) {
      this.consumePredicate();
      frame.breakAt = `wasm_exit_test${step}`;
      this.code.push(['push', 0], ['compare-jump', 'notEqual', frame.breakAt]);
      return;
    }
    if (depth !== 0 || !frame || frame.otherwise || frame.breakAt) {
      throw this.reader.error(
        'only branches to the innermost block or loop are supported'
      );
    }
    this.consumePredicate();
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

  consumePredicate() {
    if (this.values.stack.pop() !== i32Value) {
      throw this.reader.error('br_if requires an i32 operand');
    }
    this.emptyStack();
  }

  unconditional(frame) {
    const depth = this.reader.uint();
    this.emptyStack();
    const start = this.reader.offset;
    if (frame?.breakAt) {
      if (
        depth !== 0 ||
        start + 2 > this.reader.end ||
        this.reader.source[start] !== 0x0b ||
        this.reader.source[start + 1] !== 0x0b
      ) {
        throw this.reader.error('expected a loop backedge before both ends');
      }
      frame.repeats = true;
      return;
    }
    if (this.continueLoop(depth, start)) {
      return;
    }
    // The branch and fall-through agree when they cross only block ends.
    const count = depth + 1;
    const frames = this.frames.slice(-count);
    if (
      frames.length !== count ||
      frames.some((frame) => !frame.exits) ||
      start + count > this.reader.end ||
      this.reader.source
        .subarray(start, start + count)
        .some((byte) => byte !== 0x0b)
    ) {
      throw this.reader.error(
        'an unconditional branch must only skip block ends'
      );
    }
  }

  continueLoop(depth, start) {
    const restart = wasmLoopAcrossIfs(this.frames);
    if (
      restart?.depth !== depth ||
      start >= this.reader.end ||
      ![0x05, 0x0b].includes(this.reader.source[start])
    ) {
      return false;
    }
    this.code.push(['jump', restart.loop.top]);
    return true;
  }

  alternate(frame) {
    if (!frame?.otherwise || frame.hasElse) {
      throw this.reader.error('unexpected else');
    }
    this.emptyStack();
    frame.hasElse = true;
    this.code.push(['jump', frame.done], ['label', frame.otherwise]);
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
    } else if (frame.otherwise) {
      if (!frame.hasElse) {
        this.alternate(frame);
      }
      this.code.push(['label', frame.done]);
    } else {
      if (frame.breakAt) {
        if (!frame.repeats) {
          throw this.reader.error('a pre-tested loop requires a backedge');
        }
        const join = `${frame.breakAt}_join`;
        this.code.push(
          ['jump', join],
          ['label', frame.breakAt],
          ['push', 0],
          ['store', frame.guard],
          ['label', join]
        );
      } else if (!frame.repeats) {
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
    if (opcode >= 0x02 && opcode <= 0x04) {
      this.open(opcode, step);
    } else if (opcode === 0x05) {
      this.alternate(frame);
    } else if (opcode === 0x0c) {
      this.unconditional(frame);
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

function localSlots(reader, params, stateSlots) {
  const groups = reader.vector(() => {
    const count = reader.uint();
    const kind = readNumericType(
      reader,
      'only i32, i64 and f64 locals are supported'
    );
    if (count > maxItems) {
      throw reader.error('too many local slots');
    }
    return { count, kind: kind === integerValue ? undefined : kind };
  });
  const slotCount =
    params.length + groups.reduce((sum, { count }) => sum + count, 0);
  if (slotCount > maxItems) {
    throw reader.error('too many local slots');
  }
  const locals = [...params];
  // The state arrays are hidden from the original local indices.
  locals.push(...Array(stateSlots).fill(undefined));
  for (const { count, kind } of groups) {
    locals.push(...Array(count).fill(kind));
  }
  return locals;
}

function signatureInteger(reader) {
  reader.expect(0x41, 'invalid text signature entry');
  const value = Number(reader.leb(32, true));
  reader.expect(0x1a, 'invalid text signature entry');
  return value;
}

function discoverTextSignature(body, type) {
  const prefix = body.fork();
  prefix.vector(() => {
    prefix.uint();
    prefix.byte();
  });
  if (
    !prefix.takeIf(0x42) ||
    prefix.leb(64, true) !== wasmTextSignatureMarker
  ) {
    return type;
  }
  prefix.expect(0x1a, 'invalid text signature marker');
  const { params, result, exported } = type;
  const count = signatureInteger(prefix);
  if (exported || count < 1 || count > params.length + Number(!!result)) {
    throw prefix.error('invalid private text signature count');
  }
  const kinds = [result, ...params];
  let previous = -1;
  for (let index = 0; index < count; index += 1) {
    const slot = signatureInteger(prefix);
    if (slot <= previous || kinds[slot] !== integerValue) {
      throw prefix.error('invalid text signature slot');
    }
    previous = slot;
    kinds[slot] = textValue;
  }
  return {
    ...type,
    result: kinds[0],
    params: kinds.slice(1),
    instructionOffset: prefix.offset,
  };
}

function finishBody(reader, opcode, type, context, body) {
  const { name, params, result } = type;
  const { values, control, code, slotNames, memoryAccess, dispatch } = body;
  if (dispatch && result) {
    dispatch.finishResult(opcode);
  } else {
    if (opcode === 0x0f) {
      if (control.frames.length) {
        throw reader.error('return from inside a block or loop is unsupported');
      }
      reader.expect(0x0b, 'unsupported instructions after return');
    }
    if (values.stack.length > 1 || values.stack[0] !== result) {
      throw reader.error('unexpected values on the function stack');
    }
    code.push([result ? 'return' : 'return-nothing']);
  }
  reader.finish();
  context.memoryProcedures.push(...memoryAccess.helpers());
  const { globalSlot } = values;
  const stateSlots = values.stateSlots.length;
  const slotTypes = memoryAccess.slotTypes();
  values.locals.forEach((kind, slot) => {
    if (kind === realValue || kind === textValue) {
      slotTypes[slot] = kind;
    }
  });
  if (globalSlot !== undefined) {
    slotTypes[globalSlot] = 'array';
  }
  return {
    name,
    parameterCount: params.length + (name === 'main' ? 0 : stateSlots),
    slotNames,
    slotTypes,
    returnType: [realValue, textValue].includes(result) ? result : undefined,
    returns: !!result,
    comments: [],
    code: [
      ...values.initializers(
        reader,
        params.length + stateSlots,
        dispatch?.requiresZero()
      ),
      ...(name === 'main' && globalSlot !== undefined
        ? globalInitializers(context.globals, globalSlot)
        : []),
      ...(name === 'main' ? memoryAccess.initializers() : []),
      ...code,
    ],
  };
}

class SharedMemoryRequired extends Error {}

function requireSharedMemory(reader, context) {
  validateWasmMemory(reader, context.memory);
  if (!context.mainOnly) {
    throw reader.error(
      'shared linear memory requires main as the only function export'
    );
  }
  throw new SharedMemoryRequired();
}

function endsFunction(opcode, dispatch, result) {
  return (
    opcode === 0x0f ||
    opcode === 0x0b ||
    (opcode === 0x00 && dispatch && result)
  );
}

function readBody(reader, type, context) {
  const { params, name, result } = type;
  if (name === 'main' && (params.length !== 0 || result)) {
    throw reader.error('main must have no parameters or results');
  }
  const globalSlot = context.shareGlobals ? params.length : undefined;
  const memorySlot = context.shareMemory
    ? params.length + Number(context.shareGlobals)
    : undefined;
  const stateSlots = Number(context.shareGlobals) + Number(context.shareMemory);
  const locals = localSlots(reader, params, stateSlots);
  reader.offset = type.instructionOffset ?? reader.offset;
  const used = new Set(context.functionNames);
  const slotNames = Array.from({ length: locals.length }, (_, i) =>
    freshName(
      i === globalSlot
        ? 'wasm_globals'
        : i === memorySlot
          ? 'wasm_memory'
          : `wasm_local${i}`,
      used
    )
  );
  const code = [];
  const values = new BodyValues(locals, params.length, globalSlot, memorySlot);
  const dispatch = WasmDispatch.open(
    reader,
    values,
    code,
    i32Value,
    maxControlDepth
  );
  const newSlot = (base) => slotNames.push(freshName(base, used)) - 1;
  const memoryAccess = new WasmMemoryAccess(context.memory, {
    sharedSlot: memorySlot,
    allocateSlot(at) {
      if (name === 'main' && !context.hasTextImports) {
        return newSlot('wasm_memory');
      }
      return requireSharedMemory(at, context);
    },
    freshFunction: (base) => freshName(base, context.usedFunctions),
  });
  const control = new StructuredControl(reader, values, code, newSlot);
  const append = (operation, step) => {
    values.apply(reader, operation, control.frames.length !== 0);
    const [instruction, , produced, , prefix = []] = operation;
    if (dispatch) {
      dispatch.checkOperation(instruction, produced);
    }
    code.push(...prefix, instruction);
    if (
      instruction[0] === 'host-io' &&
      ['write_file', 'write_file_bytes'].includes(instruction[1])
    ) {
      // Emit the effect here. The native host returns the numeric constant zero.
      code.push(['pop']);
      if (reader.offset < reader.end && reader.source[reader.offset] === 0x1a) {
        reader.byte();
        values.stack.pop();
      } else {
        code.push(['push', 0]);
      }
    } else if (
      produced &&
      !['push', 'push-real', 'text-value'].includes(instruction[0]) &&
      !dispatch?.isDeferred(instruction)
    ) {
      // Materialize values that can change, call another function or trap.
      const slot = newSlot(`wasm_value${step}`);
      code.push(['store', slot], ['load', slot]);
    }
  };
  for (let step = 0; step < maxInstructions; step += 1) {
    const opcode = reader.byte();
    if (
      dispatch?.read(opcode, integerValue, result) ||
      control.read(opcode, step)
    ) {
      continue;
    }
    if (endsFunction(opcode, dispatch, result)) {
      return finishBody(reader, opcode, type, context, {
        values,
        control,
        code,
        slotNames,
        memoryAccess,
        dispatch,
      });
    }
    if (opcode === 0xac) {
      values.widenSigned(reader);
      continue;
    }
    const operation = readOperation(
      reader,
      opcode,
      values,
      context,
      memoryAccess,
      newSlot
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

function liftBodies(bodies, named, context, shareMemory) {
  const lifted = {
    ...context,
    shareMemory,
    numericProcedures: new Map(),
    memoryProcedures: [],
    usedFunctions: new Set(context.functionNames),
  };
  const procedures = bodies.map((body, index) =>
    readBody(
      new BinaryReader(body.source, body.offset, body.end),
      named[index],
      lifted
    )
  );
  procedures.push(
    ...lifted.numericProcedures.values(),
    ...lifted.memoryProcedures
  );
  return program([], procedures);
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
  const functions = readVector(parts.get(3), (item) => signature(item, types));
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
  const declarations = exportNames(parts.get(7), imports, functions, memory);
  const globals = readVector(parts.get(6), readGlobal);
  const bodies = readVector(parts.get(10), (item) => item.slice());
  if (declarations.length !== bodies.length) {
    throw reader.error('function and code counts differ');
  }
  const named = declarations.map((type, index) =>
    discoverTextSignature(bodies[index], type)
  );
  const functionNames = named.map(({ name }) => name);
  const mainOnly = named.filter(({ exported }) => exported).length === 1;
  const context = {
    callable: [...imports, ...named],
    functionNames,
    memory,
    globals,
    mainOnly,
    hasTextImports: imports.some(isStaticText),
    shareGlobals: mainOnly && globals.some(({ mutable }) => mutable),
  };
  try {
    return liftBodies(bodies, named, context, false);
  } catch (error) {
    if (!(error instanceof SharedMemoryRequired)) {
      throw error;
    }
    // Re-read with one byte array when calls need runtime memory, including
    // text calls that would otherwise read only the initial data.
    return liftBodies(bodies, named, context, true);
  }
}
