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

// Xcode 6 toolchains may report their version on stderr. A modern Swift
// driver cannot select Swift 1 using -swift-version.
export function swiftOneRunner({ run, execute }) {
  const tool = 'swiftc-1';
  return {
    tool,
    extension: '.swift',
    run(file, library, execution) {
      let diagnostics = '';
      const stdout = run(tool, ['-version'], {
        observeStderr(text) {
          diagnostics = text;
        },
      });
      if (
        !/^(?:Apple )?Swift version 1(?:\.\d+)+(?:\s|$)/mu.test(
          `${stdout}\n${diagnostics}`
        )
      ) {
        throw new Error('swiftc-1 must report Swift version 1.x');
      }
      if (execution?.randomDraws) {
        throw new Error('No Swift 1 random replay');
      }
      const binary = `${file}.out`;
      run(tool, ['-o', binary, file, ...library]);
      return execute(binary, [], execution);
    },
  };
}
