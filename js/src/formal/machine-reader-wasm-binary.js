// The version-1 binary encoding described by the WebAssembly core spec.
import { integer, program } from './machine-reader-shared.js';

const maxItems = 256;
const maxInstructions = 512;
const maxBytes = 4 * 1024 * 1024;
const pageBytes = 65_536;
const maxMemoryPages = 65_536;
const textDecoder = new globalThis.TextDecoder('utf-8', { ignoreBOM: true });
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
const printImports = new Map([
  ['print_integer', ['print-integer', [0x7e]]],
  ['print_newline', ['print-newline', []]],
  ['print_text', ['print-text', [0x7f, 0x7f]]],
]);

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
  const i64 = () => reader.expect(0x7e, 'only i64 value types are supported');
  const parameters = reader.vector(() => reader.byte());
  const results = reader.vector(i64).length;
  if (results > 1) {
    throw reader.error('multiple function results are unsupported');
  }
  if (
    !(
      results === 0 &&
      parameters.length === 2 &&
      parameters.every((type) => type === 0x7f)
    ) &&
    parameters.some((type) => type !== 0x7e)
  ) {
    throw reader.error(
      'only i64 parameters and the print_text signature are supported'
    );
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
  const host = printImports.get(field);
  if (
    module !== 'env' ||
    !host ||
    type.results ||
    type.params !== host[1].length ||
    !type.parameters.every((parameter, index) => parameter === host[1][index])
  ) {
    throw reader.error(`unsupported function import ${module}.${field}`);
  }
  return { ...type, operation: host[0] };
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
  return minimum * pageBytes;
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

function staticText(reader, callable, memory) {
  const offset = reader.address();
  const unsupported =
    'unsupported opcode 0x41 outside a static print_text call';
  reader.expect(0x41, unsupported);
  const length = reader.address();
  reader.expect(0x10, unsupported);
  if (callable[reader.uint()]?.operation !== 'print-text') {
    throw reader.error(unsupported);
  }
  const end = offset + length;
  if (!memory.exported || offset > 0x7fffffff || end > memory.size) {
    throw reader.error('print_text range is outside exported memory');
  }
  if (length > memory.remainingTextBytes) {
    throw reader.error('static text exceeds the supported total size');
  }
  memory.remainingTextBytes -= length;
  const text = new Uint8Array(length);
  // Memory is initially zero. Later segments take precedence in overlaps.
  for (const { start, bytes } of memory.data) {
    const first = Math.max(start, offset);
    const last = Math.min(start + bytes.length, end);
    if (first < last) {
      text.set(bytes.subarray(first - start, last - start), first - offset);
    }
  }
  return textDecoder.decode(text);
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

function readOperation(
  reader,
  opcode,
  slotCount,
  { callable, memory, globals }
) {
  if (opcode === 0x41) {
    return [['print-text', staticText(reader, callable, memory)], 0, 0];
  }
  if (opcode === 0x42) {
    return [['push', integer(reader.leb(64, true))], 0, 1];
  }
  if (opcode === 0x20 || opcode === 0x21) {
    const index = reader.uint();
    if (index >= slotCount) {
      throw reader.error('unknown local index');
    }
    return opcode === 0x20 ? [['load', index], 0, 1] : [['store', index], 1, 0];
  }
  if (opcode === 0x23) {
    return [['push', readGlobalValue(reader, globals)], 0, 1];
  }
  if (opcode === 0x10) {
    const target = callable[reader.uint()];
    if (
      !target ||
      target.name === 'main' ||
      target.operation === 'print-text'
    ) {
      throw reader.error('unsupported call target');
    }
    const instruction = target.operation
      ? [target.operation]
      : ['call', target.name, target.params];
    return [instruction, target.params, target.results];
  }
  if (opcode === 0x1a) {
    return [['pop'], 1, 0];
  }
  if (arithmetic.has(opcode)) {
    return [['arithmetic', arithmetic.get(opcode)], 2, 1];
  }
  throw reader.error(`unsupported opcode 0x${opcode.toString(16)}`);
}

function readBody(reader, type, context) {
  const { params, name, results } = type;
  if (name === 'main' && (params !== 0 || results !== 0)) {
    throw reader.error('main must have no parameters or results');
  }
  const locals = reader.vector(() => {
    const count = reader.uint();
    reader.expect(0x7e, 'only i64 locals are supported');
    if (count > maxItems) {
      throw reader.error('too many local slots');
    }
    return count;
  });
  const slotCount = params + locals.reduce((sum, count) => sum + count, 0);
  if (slotCount > maxItems) {
    throw reader.error('too many local slots');
  }
  const used = new Set(context.functionNames);
  const slotNames = Array.from({ length: slotCount }, (_, i) =>
    freshName(`wasm_local${i}`, used)
  );
  const code = [];
  // WebAssembly initializes declared locals to zero before entering the body.
  for (let index = params; index < slotCount; index += 1) {
    code.push(['push', 0], ['store', index]);
  }
  let depth = 0;
  for (let step = 0; step < maxInstructions; step += 1) {
    const opcode = reader.byte();
    if (opcode === 0x0f || opcode === 0x0b) {
      if (opcode === 0x0f) {
        reader.expect(0x0b, 'unsupported instructions after return');
      }
      reader.finish();
      if (depth !== results) {
        throw reader.error('unexpected values on the function stack');
      }
      code.push([results ? 'return' : 'return-nothing']);
      return {
        name,
        parameterCount: params,
        slotNames,
        returns: !!results,
        comments: [],
        code,
      };
    }
    const [instruction, consumed, produced] = readOperation(
      reader,
      opcode,
      slotCount,
      context
    );
    if (depth < consumed) {
      throw reader.error('instruction stack underflow');
    }
    depth += produced - consumed;
    code.push(instruction);
    // Lifting builds expressions lazily. Materialize values that can change,
    // call another function or trap at the point WebAssembly evaluates them.
    if (produced && instruction[0] !== 'push') {
      const slot = slotNames.length;
      slotNames.push(freshName(`wasm_value${step}`, used));
      code.push(['store', slot], ['load', slot]);
    }
  }
  throw reader.error('too many instructions in a straight-line function');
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
    remainingTextBytes: maxBytes,
    data: readVector(parts.get(11), (item) => readData(item, memories[0])),
  };
  const named = exportNames(parts.get(7), imports, functions, memory);
  const context = {
    callable: [...imports, ...named],
    functionNames: named.map(({ name }) => name),
    memory,
    globals: readVector(parts.get(6), readGlobal),
  };
  const bodies = readVector(parts.get(10), (item) => item.slice());
  if (named.length !== bodies.length) {
    throw reader.error('function and code counts differ');
  }
  return program(
    [],
    bodies.map((body, index) => readBody(body, named[index], context))
  );
}
