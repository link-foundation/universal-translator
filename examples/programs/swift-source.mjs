import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { withRandomProgress } from './random-progress.mjs';

const driver = fileURLToPath(
  new URL('./drivers/replay-random.swift', import.meta.url)
);

export function runSwiftSource(
  file,
  library,
  execution,
  { run, execute, executeWithRandomFixture }
) {
  const binary = `${file}.out`;
  const compile = ['-o', binary, file, ...library];
  if (!execution?.randomDraws) {
    run('swiftc', compile);
    return execute(binary, [], execution);
  }
  run('swiftc', [...compile, '-D', 'UT_RANDOM_REPLAY', driver]);
  const progress = join(dirname(file), 'random-progress');
  return withRandomProgress(progress, execution.randomDraws, (env) =>
    executeWithRandomFixture(binary, [], execution, env)
  );
}
