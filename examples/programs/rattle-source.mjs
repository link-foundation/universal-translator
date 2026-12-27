import assert from 'node:assert/strict';
import { copyFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { run } from './native-process.mjs';

// Rattle's Rust dialect is selected by the input extension. The compiler
// and library must come from the same release. Use an optional emulator
// on hosts without the instruction set required by the compiler binary.
function command(file, args = []) {
  return process.env.RATTLE_QEMU
    ? [
        process.env.RATTLE_QEMU,
        ['-s', '67108864', '-cpu', 'max', file, ...args],
      ]
    : [file, args];
}

export function compileRattle(cwd, program) {
  const lib = process.env.RATTLE_LIBRARY;
  assert.ok(
    lib,
    'Set RATTLE_LIBRARY to the compiler revision’s rattle/library directory'
  );
  writeFileSync(join(cwd, 'program.rs'), program);
  copyFileSync(
    new URL('../../common-library/common_library.rs', import.meta.url),
    join(cwd, 'common_library.rs')
  );
  const dependencies = {
    core: [],
    os: ['core'],
    access: ['core', 'os'],
    heap: ['core', 'access', 'os'],
    global: ['core'],
    alloc: ['core', 'global'],
    std: ['core', 'access', 'alloc', 'global', 'heap', 'os'],
  };
  const crates = Object.keys(dependencies);
  const [tool, args] = command(process.env.RATTLE ?? 'rattle', [
    'build',
    '--unproved',
    '--threads',
    '1',
    '--crate-name',
    'program',
    '--output',
    'program',
    '--library-crates',
    crates.join(','),
    ...crates.map((name) =>
      [`${name}=${join(lib, name, 'src/lib.rt')}`, ...dependencies[name]].join(
        ','
      )
    ),
    'program=program.rs,core,std',
  ]);
  run(tool, args, { cwd });
  return command(join(cwd, 'program'));
}
