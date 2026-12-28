// Check fixture generation independently of translator output. Reverse the
// two-field records so field insertion order cannot determine argument order.
import assert from 'node:assert/strict';
import { ioArguments } from '../../examples/rosetta/priority/recipe-machine.mjs';
import { profiles } from '../../examples/rosetta/priority/verified-recipes.mjs';
import { renderStackWat } from '../../examples/rosetta/priority/wasm-stack.mjs';

const path = ['text', 'input.txt'];
const extra = {
  'append-file': { contents: ['text', 'more'] },
  'rename-path': { destination: ['text', 'out.txt'] },
  'try-truncate-file': { size: ['number', '2'] },
};
const effects = [
  'append-file',
  'make-directory',
  'remove-file',
  'remove-directory',
  'rename-path',
];
const queries = [
  'is-file',
  'is-directory',
  'is-symlink',
  'list-directory',
  'real-path',
  'file-size',
  'try-truncate-file',
];

for (const key of [...effects, ...queries]) {
  const fields = { ...extra[key], path };
  const args = [path, ...Object.values(extra[key] ?? {})];
  assert.deepEqual(ioArguments(key, fields), args);
  const value = [key, fields];
  const rows = effects.includes(key)
    ? [[0, 'evaluate', { expression: value }]]
    : [[0, 'declare', { name: ['name', 'var0'], value }]];
  const name = key.replaceAll('-', '_');
  const array = key === 'list-directory';
  const words = args.map(() => 'i64');
  const calls = {
    nasm: `call ut_host_${name}`,
    gas: `call ut_host_${name}`,
    arm64: `bl ut_host_${name}`,
    llvm: `declare ${array ? 'ptr' : 'i64'} @ut_host_${name}(${words.join(', ')})`,
    jvm: `MachineHostIO/${name}(${'J'.repeat(args.length)})${array ? '[J' : 'J'}`,
    cil: `call int64${array ? '[]' : ''} [MachineHostIO]MachineHostIO::${name}(${args.map(() => 'int64').join(', ')})`,
    wat: `(import "env" "${name}" (func $${name} (param ${words.join(' ')}) (result i64)))`,
  };
  for (const [profile, call] of Object.entries(calls)) {
    const render =
      profile === 'wat' ? renderStackWat : profiles[profile].render;
    assert.ok(render(rows).includes(call), `${profile} expected ${call}`);
  }
}
