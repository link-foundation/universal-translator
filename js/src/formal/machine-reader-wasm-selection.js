// A selection has two function imports and a single exported function.
// Validate all type references, control flow and immediates before lifting.
import {
  i32Value,
  readType,
  signature,
} from './machine-reader-wasm-imports.js';
import {
  BinaryReader,
  sections,
  readVector,
} from './machine-reader-wasm-sections.js';
import { projectionOps, validWasmBindings } from '../meta/wasm-selection.js';
import { selectionStatement } from '../meta/scalar-selections.js';
import { node, block } from '../meta/tree.js';
import graph from '../../../data/runtime/wasm-selection.json' with { type: 'json' };

const invalid = 'Invalid WebAssembly selection';
function typeOf(reader, types, arity, result = i32Value) {
  const type = signature(reader, types);
  if (
    type.params.length !== arity ||
    !type.params.every((x) => x === i32Value) ||
    type.result !== (result || undefined)
  ) {
    throw reader.error(invalid);
  }
}

function readBindings(reader, types) {
  reader.expect(2, invalid);
  const input = /^table_(.+)$/u.exec(reader.name())?.[1];
  const key = reader.name();
  reader.expect(0, invalid);
  typeOf(reader, types, 1);
  if (!input || reader.name() !== 'ut' || reader.name() !== 'emit') {
    throw reader.error(invalid);
  }
  reader.expect(0, invalid);
  typeOf(reader, types, 1, null);
  reader.finish();
  return { input, key };
}

function readBody(code, eager) {
  code.expect(1, invalid);
  const body = code.slice();
  code.finish();
  body.expect(eager ? 1 : 0, invalid);
  if (eager) {
    body.expect(1, invalid);
    body.expect(0x7f, invalid);
  }
  for (const [op, operand] of projectionOps(eager)) {
    body.expect(graph.opcodes[op], invalid);
    if (operand !== undefined) {
      body.expect(operand, invalid);
    }
    if (op === 'if' || op === 'loop') {
      body.expect(0x40, invalid);
    }
  }
  body.expect(0x0b, invalid);
  body.finish();
}

export function readSelectionBinary(bytes) {
  if (bytes.length > 4 * 1024 * 1024) {
    return;
  }
  const reader = new BinaryReader(bytes);
  for (const byte of [0, 0x61, 0x73, 0x6d, 1, 0, 0, 0]) {
    reader.expect(byte, 'expected WebAssembly binary version 1');
  }
  const parts = sections(reader);
  if (parts.size !== 5 || ![1, 2, 3, 7, 10].every((id) => parts.has(id))) {
    return;
  }
  const probe = parts.get(2).fork();
  if (probe.uint() !== 2 || !probe.name().startsWith('table_')) {
    return;
  }
  const types = readVector(parts.get(1), readType);
  const { input, key } = readBindings(parts.get(2), types);
  const fn = parts.get(3);
  fn.expect(1, invalid);
  const eager = signature(fn.fork(), types).params.length === 1;
  typeOf(fn, types, eager ? 1 : 2);
  fn.finish();
  const entry = parts.get(7);
  entry.expect(1, invalid);
  const row = /^project_(.+)$/u.exec(entry.name())?.[1];
  entry.expect(0, invalid);
  entry.expect(2, invalid);
  entry.finish();
  if (!row || !validWasmBindings(input, row, key)) {
    throw reader.error(invalid);
  }
  readBody(parts.get(10), eager);
  return node('Program', {
    comments: [],
    imports: [],
    functions: [],
    main: block([selectionStatement({ input, row, key, eager })]),
  });
}
