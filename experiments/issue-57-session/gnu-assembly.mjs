// Check the positive and negative syntax cases with Clang's integrated
// assemblers. Do not link or execute object code.
import { spawnSync } from 'node:child_process';
import samples from '../../data/grammars/gnu-asm/samples.json' with { type: 'json' };

for (const { target, feature, source, ok } of samples) {
  const arch = target === 'gas' ? 'x86_64' : 'aarch64';
  const native = spawnSync(
    'clang',
    [
      `--target=${arch}-linux-gnu`,
      '-x',
      'assembler',
      '-c',
      '-o',
      '/dev/null',
      '-',
    ],
    { input: source, encoding: 'utf8' }
  );
  if (native.error || ![0, 1].includes(native.status)) {
    throw native.error ?? new Error(native.stderr);
  }
  const assembled = native.status === 0;
  console.log(JSON.stringify({ target, feature, expected: ok, assembled }));
  if (ok !== assembled || process.env.ROSETTA_VERBOSE === '1') {
    console.error(native.stderr);
  }
  if (ok !== assembled) {
    process.exitCode = 1;
  }
}
