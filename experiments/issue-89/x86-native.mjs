// Cross-check the two ELF64 fixture syntaxes on a Linux host of another
// architecture. X86_SYSROOT contains usr/include and usr/lib/x86_64-linux-gnu.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { run } from '../../examples/programs/native-process.mjs';
import { assertBehavior } from '../../scripts/check-rosetta.mjs';
import { native } from './typed-batches.mjs';

export function checkX86(source, profile, runs, sysroot) {
  const cwd = mkdtempSync(join(tmpdir(), 'ut-x86-'));
  const root = resolve(sysroot);
  const clang = ['--target=x86_64-linux-gnu', `--sysroot=${root}`];
  const lib = join(root, 'usr/lib/x86_64-linux-gnu');
  const host = fileURLToPath(
    new URL('../../common-library/machine_host_io.c', import.meta.url)
  );
  const program = join(cwd, 'test');
  try {
    writeFileSync(join(cwd, 'source.s'), source);
    if (profile === 'nasm') {
      run('nasm', ['-f', 'elf64', 'source.s', '-o', 'source.o'], { cwd });
    } else {
      run('clang', [...clang, '-c', 'source.s', '-o', 'source.o'], { cwd });
    }
    run('clang', [...clang, '-c', host, '-o', 'host.o'], { cwd });
    run(
      'ld.lld',
      [
        '--threads=1',
        '--dynamic-linker',
        '/lib64/ld-linux-x86-64.so.2',
        join(lib, 'crt1.o'),
        join(lib, 'crti.o'),
        'source.o',
        'host.o',
        join(lib, 'libm.so.6'),
        join(lib, 'libc.so.6'),
        join(lib, 'libc_nonshared.a'),
        join(lib, 'crtn.o'),
        '-o',
        program,
      ],
      { cwd }
    );
    const emulator = process.env.QEMU_X86_64 ?? 'qemu-x86_64';
    assertBehavior(
      (_, _id, io) => native(io, emulator, ['-L', join(root, 'usr'), program]),
      source,
      profile,
      runs
    );
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}
