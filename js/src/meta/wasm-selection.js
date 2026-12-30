// Index 0 holds the row count. Index 1 is a loop local for a snapshot and
// a parameter for an indexed view. A host cell handle may itself be null.
import graph from '../../../data/runtime/wasm-selection.json' with { type: 'json' };

export function projectionOps(eager) {
  return [
    ...(eager ? graph.iterate : []),
    ...graph.bounds,
    ...(eager ? graph.count : graph.exhausted),
    ...graph.exit,
    ...graph.project,
    ...(eager ? [...graph.advance, ...graph.count] : graph.written),
  ];
}

export function validWasmBindings(input, row, key) {
  return (
    [input, row].every((x) => /^[a-zA-Z][a-zA-Z0-9_]*$/u.test(x)) &&
    /^[a-zA-Z_][a-zA-Z_0-9 ]*$/u.test(key)
  );
}

export function wasmProjection({ input, row, key }, eager) {
  if (!validWasmBindings(input, row, key)) {
    return;
  }
  const params = eager
    ? '(param i32) (result i32) (local i32)'
    : '(param i32 i32) (result i32)';
  const lines = [
    '(module',
    `  (import "table_${input}" "${key}" (func (param i32) (result i32)))`,
    '  (import "ut" "emit" (func (param i32)))',
    `  (func (export "project_${row}") ${params}`,
  ];
  let depth = 2;
  for (const op of projectionOps(eager)) {
    if (op[0] === 'end') {
      depth--;
    }
    lines.push(`${'  '.repeat(depth)}${op.join(' ')}`);
    if (['loop', 'if'].includes(op[0])) {
      depth++;
    }
  }
  return [...lines, '  )', ')', ''].join('\n');
}

// Keep quoted field names atomic when checking the instruction stream.
const tokens = (code) => code.match(/"[^"]*"|[()]|[^\s()"]+|"/gu) ?? [];

export function readWasmProjection(source) {
  if (!source.includes('"table_') || !source.includes('"project_')) {
    return;
  }
  const words = tokens(source);
  const input = /^"table_(\w+)"$/u.exec(words[4])?.[1];
  const key = /^"([^"]+)"$/u.exec(words[5])?.[1];
  const row = /^"project_(\w+)"$/u.exec(
    words[words.indexOf('export') + 1]
  )?.[1];
  if (!input || !row || !key) {
    return;
  }
  const eager = words.includes('local');
  const generated = wasmProjection({ input, row, key }, eager);
  if (!generated) {
    return;
  }
  const expected = tokens(generated);
  if (
    words.length === expected.length &&
    expected.every((word, i) => words[i] === word)
  ) {
    return { input, row, key, eager };
  }
}
