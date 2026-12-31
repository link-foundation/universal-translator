// Cross-check the two ELF64 fixture syntaxes on a Linux host of another
// architecture. X86_SYSROOT contains usr/include and usr/lib/x86_64-linux-gnu.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { run } from '../../examples/programs/native-process.mjs';
import { withRandomProgress } from '../../examples/programs/random-progress.mjs';
import { assertBehavior } from '../../scripts/check-rosetta.mjs';
import { native } from './typed-batches.mjs';

export function checkX86(source, profile, runs, sysroot) {
  // Some inputs never reach the call. Only link the replay driver when
  // the observation supplies draws, as it checks the fixture at startup.
  const replay = Boolean(runs[0]?.randomDraws);
  if (runs.some((io) => Boolean(io.randomDraws) !== replay)) {
    for (const mode of [true, false]) {
      checkX86(
        source,
        profile,
        runs.filter((io) => Boolean(io.randomDraws) === mode),
        sysroot
      );
    }
    return;
  }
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
    if (replay) {
      const driver = fileURLToPath(
        new URL(
          '../../examples/programs/drivers/replay-random-native.c',
          import.meta.url
        )
      );
      run('clang', [...clang, '-c', driver, '-o', 'replay.o'], { cwd });
      clang.push('-DUT_REPLAY_RANDOM');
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
        ...(replay ? ['replay.o'] : []),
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
    const args = ['-L', join(root, 'usr'), program];
    assertBehavior(
      (_, _id, { randomDraws, ...io }) =>
        randomDraws
          ? withRandomProgress(join(cwd, 'progress'), randomDraws, (env) =>
              native(io, emulator, args, {
                ...process.env,
                ...env,
                UT_NATIVE_RANDOM_BOUND: String(randomDraws.bound),
                UT_NATIVE_RANDOM_VALUES: randomDraws.values.join(','),
              })
            )
          : native(io, emulator, args),
      source,
      profile,
      runs
    );
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}
