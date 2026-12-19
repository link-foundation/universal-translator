// Compare the free-form reader with a compiler. The compiler also checks
// declarations and target-specific types and accepts some legacy extensions.
import { spawnSync } from 'node:child_process';
import samples from '../../data/grammars/fortran/scanner-samples.json' with { type: 'json' };

for (const { feature, source, ok } of samples) {
  const { status, error, stderr } = spawnSync(
    'gfortran',
    ['-x', 'f95-cpp-input', '-ffree-form', '-std=legacy', '-fsyntax-only', '-'],
    { input: source, encoding: 'utf8' }
  );
  if (error || (status !== 0 && !/Error:/u.test(stderr))) {
    throw error ?? new Error(stderr);
  }
  const native = status === 0;
  console.log(JSON.stringify({ feature, ok, native }));
  if (ok !== native && process.env.ROSETTA_VERBOSE) {
    console.error(feature, stderr);
  }
}
