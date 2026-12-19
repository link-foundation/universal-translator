// The lint pass also checks class names rejected after tokenization.
// Feed each sample to standard input in syntax-check mode only.
import { spawnSync } from 'node:child_process';
import samples from '../../data/grammars/php/scanner-samples.json' with { type: 'json' };

for (const { feature, source, ok } of samples) {
  const { status, error, stdout, stderr } = spawnSync('php', ['-n', '-l'], {
    input: source,
    encoding: 'utf8',
  });
  if (error || (status !== 0 && !/Errors parsing/u.test(stdout + stderr))) {
    throw error ?? new Error(stdout + stderr);
  }
  const native = status === 0;
  console.log(JSON.stringify({ feature, native }));
  if (ok !== native) {
    process.exitCode = 1;
  }
}
