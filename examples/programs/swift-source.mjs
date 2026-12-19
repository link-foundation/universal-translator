import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isRandomDrawFixture } from './io-fixtures.mjs';
import { withRandomProgress } from './random-progress.mjs';

const driver = fileURLToPath(
  new URL('./drivers/replay-random.swift', import.meta.url)
);

export function runSwiftSource(
  file,
  library,
  execution,
  { run, execute, executeWithRandomFixture },
  compiler = 'swiftc'
) {
  const binary = `${file}.out`;
  const compile = ['-o', binary, file, ...library];
  if (!execution?.randomDraws) {
    run(compiler, compile);
    return execute(binary, [], execution);
  }
  const replay =
    compiler === 'swiftc-1'
      ? swiftOneDriver(file, execution.randomDraws)
      : driver;
  run(compiler, [...compile, '-D', 'UT_RANDOM_REPLAY', replay]);
  const progress = join(dirname(file), 'random-progress');
  return withRandomProgress(progress, execution.randomDraws, (env) =>
    executeWithRandomFixture(binary, [], execution, env)
  );
}

// Swift 1 has neither ProcessInfo.processInfo nor the modern Data API.
// Embed only validated integer literals. Keep progress outside the fixture's
// working directory and close the stream before rejecting a draw.
function swiftOneDriver(file, draws) {
  if (!isRandomDrawFixture(draws)) {
    throw new Error('malformed random draw fixture');
  }
  const path = join(dirname(file), 'replay-random.swift');
  writeFileSync(
    path,
    `import Darwin

private let utReplayValues: [Int] = [${draws.values.join(', ')}]
private var utReplayIndex = 0

func utHostRandomBelow(limit: Int) -> Int {
    let output = Darwin.fopen(Darwin.getenv("UT_NATIVE_RANDOM_PROGRESS"), "a")
    if limit != ${draws.bound} {
        Darwin.fputs("B", output)
        Darwin.fclose(output)
        Darwin.fputs("random draw bound differs from fixture\\n", Darwin.stderr)
        Darwin.exit(1)
    }
    if utReplayIndex >= utReplayValues.count {
        Darwin.fputs("E", output)
        Darwin.fclose(output)
        Darwin.fputs("random draw after fixture exhaustion\\n", Darwin.stderr)
        Darwin.exit(1)
    }
    Darwin.fputs("+", output)
    Darwin.fclose(output)
    let value = utReplayValues[utReplayIndex]
    utReplayIndex += 1
    return value
}
`
  );
  return path;
}

// Xcode 6 toolchains may report their version on stderr. A modern Swift
// driver cannot select Swift 1 using -swift-version.
export function swiftOneRunner(tools) {
  const tool = 'swiftc-1';
  return {
    tool,
    extension: '.swift',
    run(file, library, execution) {
      let diagnostics = '';
      const stdout = tools.run(tool, ['-version'], {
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
      return runSwiftSource(file, library, execution, tools, tool);
    },
  };
}
