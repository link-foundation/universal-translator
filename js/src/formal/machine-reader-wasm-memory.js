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

// Body of the writer's new_array function, including local declarations.
// Require the complete implementation: checking just the signature would
// discard arbitrary side effects. The binary tests reassemble the writer.
const allocatorBody = [
  0x03, 0x01, 0x7f, 0x01, 0x7e, 0x02, 0x7f, 0x23, 0x00, 0x21, 0x02, 0x20, 0x00,
  0x41, 0x7f, 0x20, 0x02, 0x6b, 0x41, 0x03, 0x76, 0xad, 0x5a, 0x04, 0x40, 0x00,
  0x0b, 0x20, 0x02, 0x20, 0x00, 0xa7, 0x41, 0x03, 0x74, 0x41, 0x08, 0x6a, 0x6a,
  0x22, 0x04, 0x41, 0x01, 0x6b, 0x41, 0x10, 0x76, 0x41, 0x01, 0x6a, 0x22, 0x05,
  0x3f, 0x00, 0x4b, 0x04, 0x40, 0x20, 0x05, 0x3f, 0x00, 0x6b, 0x40, 0x00, 0x41,
  0x7f, 0x46, 0x04, 0x40, 0x00, 0x0b, 0x0b, 0x20, 0x04, 0x24, 0x00, 0x20, 0x02,
  0x20, 0x00, 0x37, 0x03, 0x00, 0x03, 0x40, 0x20, 0x03, 0x20, 0x00, 0x53, 0x04,
  0x40, 0x20, 0x02, 0x20, 0x03, 0xa7, 0x41, 0x03, 0x74, 0x6a, 0x20, 0x01, 0x37,
  0x03, 0x08, 0x20, 0x03, 0x42, 0x01, 0x7c, 0x21, 0x03, 0x0c, 0x01, 0x0b, 0x0b,
  0x20, 0x02, 0x41, 0x08, 0x6a, 0xad, 0x0b,
];

export function arrayAllocator(
  reader,
  bodies,
  named,
  imports,
  globals,
  memory
) {
  const body = bodies.at(-1);
  const fn = named.at(-1);
  const hostArrays = imports.some(
    (i) => i.result === 'text array' || i.result === 'integer array'
  );
  const matched =
    body &&
    body.end - body.offset === allocatorBody.length &&
    allocatorBody.every((byte, i) => byte === body.source[body.offset + i]);
  if (!matched) {
    if (
      memory.arrayHeap ||
      hostArrays ||
      imports.some((i) => i.expects?.[1] === 'integer array')
    ) {
      throw reader.error('expected the WebAssembly array allocator');
    }
    return undefined;
  }
  validateHeap(reader, globals, memory);
  if (
    fn.params.length !== 2 ||
    fn.params.some((k) => k !== 'integer') ||
    fn.result !== 'integer' ||
    (fn.exported && fn.name !== 'allocate_array') ||
    fn.exported !== !!memory.arrayHeap ||
    (hostArrays && !fn.exported)
  ) {
    throw reader.error('invalid WebAssembly array allocator');
  }
  return imports.length + named.length - 1;
}

function validateHeap(reader, globals, memory) {
  const heap = globals[0];
  if (
    !memory.exported ||
    !memory.size ||
    globals.length !== 1 ||
    heap.kind !== 'i32 integer' ||
    !heap.mutable ||
    heap.initial < 0n ||
    heap.initial > BigInt(memory.size) ||
    heap.initial % 8n !== 0n ||
    memory.data.some(
      ({ start, bytes }) => start + bytes.length > Number(heap.initial)
    )
  ) {
    throw reader.error('invalid WebAssembly array heap');
  }
}

const arrayElements = new Map([
  ['integer array', 'integer'],
  ['real array', 'real bits'],
  ['text array', 'text'],
]);

const arrayKinds = new Map(
  [...arrayElements].map(([kind, value]) => [value, kind])
);

function reserveTemp(reader, values, index) {
  if (
    index >= values.locals.length ||
    (values.locals[index] && values.locals[index] !== 'scratch')
  ) {
    throw reader.error('invalid WebAssembly array temporary');
  }
  values.locals[index] = 'scratch';
}

// Match full address computations only on proven array pointers. The
// length occupies the eight bytes before the first element. Each element
// is one i64, including an opaque host handle for a text element.
export function arrayInstruction(reader, opcode, values, allocator, code) {
  if (allocator === undefined) {
    return false;
  }
  const cursor = reader.fork();
  const { stack } = values;
  const top = stack.at(-1);
  const take = (...bytes) => bytes.every((b) => cursor.takeIf(b));
  function emit(name, count, result) {
    reader.offset = cursor.offset;
    stack.length -= count;
    if (result) {
      stack.push(result);
    }
    code.push([name]);
    return true;
  }
  if (opcode === 0x10 && cursor.uint() === allocator) {
    if (!arrayKinds.has(top) || stack.at(-2) !== 'integer') {
      throw reader.error('invalid new_array operands');
    }
    return emit('new-array', 2, arrayKinds.get(top));
  }
  if (opcode >= 0x20 && opcode <= 0x22) {
    return arrayLocal(reader, cursor, opcode, values, take, emit);
  }
  if ([0x23, 0x24, 0x28, 0x2b, 0x2d, 0x36, 0x39, 0xfc].includes(opcode)) {
    throw reader.error('cannot alias the WebAssembly array heap');
  }
  return arrayAccess(opcode, stack, take, emit);
}

function arrayAccess(opcode, stack, take, emit) {
  const top = stack.at(-1);
  if (
    opcode === 0x42 &&
    arrayElements.has(top) &&
    take(8, 0x7d, 0xa7, 0x29, 3, 0)
  ) {
    return emit('array-length', 1, 'integer');
  }
  if (
    opcode === 0x42 &&
    top === 'integer' &&
    arrayElements.has(stack.at(-2)) &&
    take(3, 0x86)
  ) {
    return emit('element-index', 1, 'element index');
  }
  const element = arrayElements.get(stack.at(-2));
  if (
    opcode === 0x7c &&
    top === 'element index' &&
    element &&
    take(0xa7, element === 'real bits' ? 0x2b : 0x29, 3, 0)
  ) {
    return element === 'real bits'
      ? emit('load-real-element', 2, 'real')
      : emit('load-element', 2, element);
  }
  return false;
}

function takeArrayStore(take, kind) {
  return kind === 'real bits' ? take(0xbf, 0x39, 3, 0) : take(0x37, 3, 0);
}

function arrayLocal(reader, cursor, opcode, values, take, emit) {
  const slot = cursor.uint();
  const { stack, locals } = values;
  if (
    opcode === 0x22 &&
    arrayElements.has(stack.at(-1)) &&
    take(0x20) &&
    cursor.uint() === slot
  ) {
    reserveTemp(reader, values, slot);
    return emit('dup', 0, stack.at(-1));
  }
  if (
    opcode === 0x21 &&
    arrayElements.has(stack.at(-3)) &&
    stack.at(-2) === 'element index' &&
    stack.at(-1) === arrayElements.get(stack.at(-3)) &&
    take(0x7c, 0xa7, 0x20) &&
    cursor.uint() === slot &&
    takeArrayStore(take, stack.at(-1))
  ) {
    reserveTemp(reader, values, slot);
    return emit(
      stack.at(-1) === 'real bits' ? 'store-real-element' : 'store-element',
      3
    );
  }
  checkArrayLocal(reader, locals[slot], opcode, stack.at(-1));
  return false;
}

function checkArrayLocal(reader, kind, opcode, top) {
  if (kind === 'scratch' || (opcode !== 0x20 && top === 'element index')) {
    throw reader.error('unexpected use of WebAssembly array temporary');
  }
}
