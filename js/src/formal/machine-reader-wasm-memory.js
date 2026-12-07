// Lift the fixed, byte-addressed memory used by a WebAssembly main function.
const bytesPerWord = 4;
const memoryType = 'array';
const memoryBytesLimit = 1024 * 1024;
const initializedBytesLimit = 4096;

function procedure(name, parameters, locals, returns, code) {
  const slotNames = [...parameters, ...locals];
  const slotTypes = slotNames.map((slot) =>
    slot === 'memory' ? memoryType : 'integer'
  );
  return {
    name,
    parameterCount: parameters.length,
    slotNames,
    slotTypes,
    returns,
    comments: [],
    code,
  };
}

function guardAddress(name, size) {
  const code = [];
  const last = ['push', size - bytesPerWord];
  for (const [label, left, right, safe] of [
    ['nonnegative', [['load', 0]], [['push', 0]], 'greaterOrEqual'],
    ['offset_fits', [['load', 1]], [last], 'lessOrEqual'],
    [
      'word_fits',
      [['load', 0]],
      [last, ['load', 1], ['arithmetic', 'subtract']],
      'lessOrEqual',
    ],
  ]) {
    code.push(
      ...left,
      ...right,
      ['compare-jump', safe, label],
      ['trap'],
      ['jump', `${label}_done`],
      ['label', label],
      ['label', `${label}_done`]
    );
  }
  code.push(['load', 0], ['load', 1], ['arithmetic', 'add'], ['return']);
  return procedure(name, ['base', 'offset'], [], true, code);
}

function atByte(memory, address, byte) {
  return [
    ['load', memory],
    ['load', address],
    ...(byte === 0
      ? []
      : [
          ['push', byte],
          ['arithmetic', 'add'],
        ]),
    ['element-index'],
  ];
}

function loadWord(name, address) {
  const code = [
    ['load', 0],
    ['load', 1],
    ['call', address, 2],
    ['store', 3],
    ...atByte(2, 3, 3),
    ['load-element'],
    ['store', 4],
    ['load', 4],
    ['push', 128],
    ['compare-jump', 'less', 'unsigned_high'],
    ['load', 4],
    ['push', 256],
    ['arithmetic', 'subtract'],
    ['store', 4],
    ['jump', 'signed_high'],
    ['label', 'unsigned_high'],
    ['label', 'signed_high'],
    ['load', 4],
    ['push', 256 ** 3],
    ['arithmetic', 'multiply'],
  ];
  for (const byte of [2, 1, 0]) {
    code.push(...atByte(2, 3, byte), ['load-element']);
    if (byte !== 0) {
      code.push(['push', 256 ** byte], ['arithmetic', 'multiply']);
    }
    code.push(['arithmetic', 'add']);
  }
  code.push(['return']);
  return procedure(
    name,
    ['base', 'offset', 'memory'],
    ['address', 'high'],
    true,
    code
  );
}

function storeWord(name, address) {
  const code = [
    ['load', 0],
    ['load', 2],
    ['call', address, 2],
    ['store', 4],
    ['load', 1],
    ['store', 5],
  ];
  for (let byte = 0; byte < bytesPerWord; byte += 1) {
    code.push(
      ['load', 5],
      ['push', 256],
      ['arithmetic', 'remainder'],
      ['push', 256],
      ['arithmetic', 'add'],
      ['push', 256],
      ['arithmetic', 'remainder'],
      ['store', 6],
      ...atByte(3, 4, byte),
      ['load', 6],
      ['store-element']
    );
    if (byte + 1 < bytesPerWord) {
      code.push(
        ['load', 5],
        ['load', 6],
        ['arithmetic', 'subtract'],
        ['push', 256],
        ['arithmetic', 'divide'],
        ['store', 5]
      );
    }
  }
  code.push(['return-nothing']);
  return procedure(
    name,
    ['base', 'value', 'offset', 'memory'],
    ['address', 'remaining', 'octet'],
    false,
    code
  );
}

export class WasmMemoryAccess {
  constructor(memory, allow, allocateSlot, freshFunction) {
    this.memory = memory;
    this.allow = allow;
    this.allocateSlot = allocateSlot;
    this.freshFunction = freshFunction;
    this.slot = null;
    this.procedures = new Map();
  }

  initializeSlot(reader) {
    const { memory } = this;
    if (!this.allow) {
      throw reader.error(
        'linear memory access requires main without static text imports'
      );
    }
    if (memory.size === undefined) {
      throw reader.error('linear memory access requires a declared memory');
    }
    if (memory.size > memoryBytesLimit) {
      throw reader.error('linear memory exceeds the supported initial size');
    }
    if (
      memory.data.reduce((sum, { bytes }) => sum + bytes.length, 0) >
      initializedBytesLimit
    ) {
      throw reader.error(
        'linear memory data exceeds the supported initial size'
      );
    }
    this.slot = this.allocateSlot('wasm_memory');
    this.checkAddress = guardAddress(
      this.freshFunction('wasm_memory_address'),
      memory.size
    );
  }

  operation(reader, opcode, kind) {
    if (this.slot === null) {
      this.initializeSlot(reader);
    }
    if (reader.uint() > 2) {
      throw reader.error('invalid alignment for an i32 memory access');
    }
    const offset = reader.uint();
    const loading = opcode === 0x28;
    let helper = this.procedures.get(opcode);
    if (!helper) {
      const build = loading ? loadWord : storeWord;
      const name = this.freshFunction(
        loading ? 'wasm_memory_load' : 'wasm_memory_store'
      );
      helper = build(name, this.checkAddress.name);
      this.procedures.set(opcode, helper);
    }
    return [
      ['call', helper.name, helper.parameterCount],
      loading ? 1 : 2,
      loading ? kind : undefined,
      kind,
      [
        ['push', offset],
        ['load', this.slot],
      ],
    ];
  }

  initializers() {
    if (this.slot === null) {
      return [];
    }
    const code = [
      ['push', this.memory.size],
      ['push', 0],
      ['new-array'],
      ['store', this.slot],
    ];
    for (const { start, bytes } of this.memory.data) {
      for (const [index, byte] of bytes.entries()) {
        code.push(
          ['load', this.slot],
          ['push', start + index],
          ['element-index'],
          ['push', byte],
          ['store-element']
        );
      }
    }
    return code;
  }

  slotTypes() {
    if (this.slot === null) {
      return [];
    }
    const types = [];
    types[this.slot] = memoryType;
    return types;
  }

  helpers() {
    return this.slot === null
      ? []
      : [
          this.checkAddress,
          this.procedures.get(0x28),
          this.procedures.get(0x36),
        ].filter(Boolean);
  }
}
