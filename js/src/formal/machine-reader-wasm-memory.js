// Lift a WebAssembly module's fixed, byte-addressed memory.
const bytesPerWord = 4;
const bytesPerReal = 8;
const memoryType = 'array';
const memoryBytesLimit = 1024 * 1024;
const initializedBytesLimit = 4096;

export function readWasmData(reader, memoryBytes) {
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

export function validateWasmMemory(reader, memory) {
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
    throw reader.error('linear memory data exceeds the supported initial size');
  }
}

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

function guardAddress(name, size, width) {
  const code = [];
  const last = ['push', size - width];
  for (const [label, left, right, safe] of [
    ['nonnegative', [['load', 0]], [['push', 0]], 'greaterOrEqual'],
    ['offset_fits', [['load', 1]], [last], 'lessOrEqual'],
    [
      'access_fits',
      [['load', 0]],
      [last, ['load', 1], ['arithmetic', 'subtract']],
      'lessOrEqual',
    ],
  ]) {
    code.push(...left, ...right);
    trapUnless(code, safe, label);
  }
  code.push(['load', 0], ['load', 1], ['arithmetic', 'add'], ['return']);
  return procedure(name, ['base', 'offset'], [], true, code);
}

function loadReal(name, address) {
  return {
    ...procedure(name, ['base', 'offset', 'memory'], [], true, [
      ['load', 2],
      ['load', 0],
      ['load', 1],
      ['call', address, 2],
      ['host-io', 'decode_binary64_le'],
      ['return'],
    ]),
    returnType: 'real',
  };
}

function trapUnless(code, safe, label) {
  const done = `${label}_done`;
  code.push(
    ['compare-jump', safe, label],
    ['trap'],
    ['jump', done],
    ['label', label],
    ['label', done]
  );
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

function loadByte(name, address) {
  return procedure(name, ['base', 'offset', 'memory'], [], true, [
    ['load', 2],
    ['load', 0],
    ['load', 1],
    ['call', address, 2],
    ['element-index'],
    ['load-element'],
    ['return'],
  ]);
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

function storeReal(name, address) {
  const code = [
    ['load', 0],
    ['load', 2],
    ['call', address, 2],
    ['store', 4],
    ['load', 1],
    ['host-io', 'encode_binary64_le'],
    ['store', 5],
  ];
  for (let byte = 0; byte < bytesPerReal; byte += 1) {
    code.push(
      ...atByte(3, 4, byte),
      ['load', 5],
      ['push', byte],
      ['element-index'],
      ['load-element'],
      ['store-element']
    );
  }
  code.push(['return-nothing']);
  const helper = procedure(
    name,
    ['base', 'value', 'offset', 'memory'],
    ['address', 'octets'],
    false,
    code
  );
  helper.slotTypes[1] = 'real';
  helper.slotTypes[5] = memoryType;
  return helper;
}

function copyBytes(name, size) {
  const code = [
    ['load', 2],
    ['push', size],
  ];
  trapUnless(code, 'lessOrEqual', 'count_fits');
  code.push(['load', 2], ['push', 0]);
  trapUnless(code, 'greaterOrEqual', 'count_nonnegative');
  // Check both complete ranges before the first write.
  for (const [slot, prefix] of [
    [0, 'destination'],
    [1, 'source'],
  ]) {
    code.push(['load', slot], ['push', 0]);
    trapUnless(code, 'greaterOrEqual', `${prefix}_nonnegative`);
    code.push(
      ['load', slot],
      ['push', size],
      ['load', 2],
      ['arithmetic', 'subtract']
    );
    trapUnless(code, 'lessOrEqual', `${prefix}_fits`);
  }
  code.push(
    ['push', 1],
    ['store', 4],
    ['load', 0],
    ['load', 1],
    ['compare-jump', 'lessOrEqual', 'forward'],
    ['push', -1],
    ['store', 4]
  );
  // Copy backward when the destination begins above the source.
  for (const slot of [0, 1]) {
    code.push(
      ['load', slot],
      ['load', 2],
      ['arithmetic', 'add'],
      ['push', 1],
      ['arithmetic', 'subtract'],
      ['store', slot]
    );
  }
  code.push(
    ['jump', 'copy_ready'],
    ['label', 'forward'],
    ['label', 'copy_ready'],
    ['label', 'copy_top'],
    ['load', 2],
    ['push', 0],
    ['compare-jump', 'equal', 'copy_done'],
    ...atByte(3, 0, 0),
    ...atByte(3, 1, 0),
    ['load-element'],
    ['store-element']
  );
  for (const slot of [0, 1]) {
    code.push(
      ['load', slot],
      ['load', 4],
      ['arithmetic', 'add'],
      ['store', slot]
    );
  }
  code.push(
    ['load', 2],
    ['push', 1],
    ['arithmetic', 'subtract'],
    ['store', 2],
    ['jump', 'copy_top'],
    ['label', 'copy_done'],
    ['return-nothing']
  );
  return procedure(
    name,
    ['destination', 'source', 'count', 'memory'],
    ['step'],
    false,
    code
  );
}

export class WasmMemoryAccess {
  constructor(memory, { sharedSlot, allocateSlot, freshFunction }) {
    this.memory = memory;
    this.allocateSlot = allocateSlot;
    this.freshFunction = freshFunction;
    this.slot = sharedSlot;
    this.procedures = new Map();
  }

  initializeSlot(reader) {
    validateWasmMemory(reader, this.memory);
    this.slot = this.allocateSlot(reader);
  }

  operation(reader, opcode, integerKind, realKind) {
    if (opcode === 0xfc) {
      return this.copyOperation(reader, integerKind);
    }
    if (this.slot === undefined) {
      this.initializeSlot(reader);
    }
    if (opcode === 0x2b || opcode === 0x39) {
      return this.realOperation(reader, opcode, integerKind, realKind);
    }
    if (opcode === 0x2d) {
      return this.byteLoad(reader, integerKind);
    }
    if (reader.uint() > 2) {
      throw reader.error('invalid alignment for an i32 memory access');
    }
    const offset = reader.uint();
    const loading = opcode === 0x28;
    let helper = this.procedures.get(opcode);
    if (!helper) {
      this.checkAddress ??= guardAddress(
        this.freshFunction('wasm_memory_address'),
        this.memory.size,
        bytesPerWord
      );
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
      loading ? integerKind : undefined,
      integerKind,
      [
        ['push', offset],
        ['load', this.slot],
      ],
    ];
  }

  byteLoad(reader, kind) {
    if (reader.uint() !== 0) {
      throw reader.error('invalid alignment for an i32.load8_u memory access');
    }
    const offset = reader.uint();
    let helper = this.procedures.get(0x2d);
    if (!helper) {
      this.byteAddress = guardAddress(
        this.freshFunction('wasm_memory_address_byte'),
        this.memory.size,
        1
      );
      helper = loadByte(
        this.freshFunction('wasm_memory_load_byte'),
        this.byteAddress.name
      );
      this.procedures.set(0x2d, helper);
    }
    return [
      ['call', helper.name, helper.parameterCount],
      1,
      kind,
      kind,
      [
        ['push', offset],
        ['load', this.slot],
      ],
    ];
  }

  realOperation(reader, opcode, integerKind, realKind) {
    if (reader.uint() > 3) {
      throw reader.error('invalid alignment for an f64 memory access');
    }
    const offset = reader.uint();
    this.realAddress ??= guardAddress(
      this.freshFunction('wasm_memory_address_f64'),
      this.memory.size,
      bytesPerReal
    );
    const loading = opcode === 0x2b;
    let helper = this.procedures.get(opcode);
    if (!helper) {
      const build = loading ? loadReal : storeReal;
      const name = this.freshFunction(
        loading ? 'wasm_memory_load_f64' : 'wasm_memory_store_f64'
      );
      helper = build(name, this.realAddress.name);
      this.procedures.set(opcode, helper);
    }
    return [
      ['call', helper.name, helper.parameterCount],
      loading ? 1 : 2,
      loading ? realKind : undefined,
      loading ? integerKind : [integerKind, realKind],
      [
        ['push', offset],
        ['load', this.slot],
      ],
    ];
  }

  copyOperation(reader, kind) {
    const subopcode = reader.uint();
    if (subopcode !== 10) {
      throw reader.error(`unsupported opcode 0xfc ${subopcode}`);
    }
    if (reader.uint() !== 0 || reader.uint() !== 0) {
      throw reader.error('memory.copy only supports memory index 0');
    }
    if (this.slot === undefined) {
      this.initializeSlot(reader);
    }
    let helper = this.procedures.get(0xfc);
    if (!helper) {
      helper = copyBytes(
        this.freshFunction('wasm_memory_copy'),
        this.memory.size
      );
      this.procedures.set(0xfc, helper);
    }
    return [
      ['call', helper.name, helper.parameterCount],
      3,
      undefined,
      kind,
      [['load', this.slot]],
    ];
  }

  initializers() {
    if (this.slot === undefined) {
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
    if (this.slot === undefined) {
      return [];
    }
    const types = [];
    types[this.slot] = memoryType;
    return types;
  }

  helpers() {
    return this.slot === undefined
      ? []
      : [
          this.checkAddress,
          this.realAddress,
          this.byteAddress,
          this.procedures.get(0x28),
          this.procedures.get(0x36),
          this.procedures.get(0xfc),
          this.procedures.get(0x2b),
          this.procedures.get(0x39),
          this.procedures.get(0x2d),
        ].filter(Boolean);
  }
}
