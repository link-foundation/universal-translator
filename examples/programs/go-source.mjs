import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const driver = fileURLToPath(
  new URL('./drivers/replay-random.go', import.meta.url)
);

export function runGoSource(
  file,
  library,
  execution,
  { run, execute, executeWithRandomFixture }
) {
  if (!execution) {
    return run('go', ['run', file, ...library]);
  }
  const binary = `${file}.out`;
  // go run interprets a leading .go argument as a compiler input.
  if (!execution.randomDraws) {
    run('go', ['build', '-o', binary, file, ...library]);
    return execute(binary, [], execution);
  }

  const directory = dirname(file);
  const replay = join(directory, 'replay_random.go');
  const bindings = join(directory, 'replay_bindings.go');
  const progress = join(directory, 'random-progress');
  const names = [
    ...readFileSync(file, 'utf8').matchAll(
      /^var (ut_random_below\d*) = rand\.Intn$/gmu
    ),
  ].map(([, name]) => name);
  copyFileSync(driver, replay);
  writeFileSync(
    bindings,
    names.length
      ? `package main
func init() {
    draw := utLoadRandomReplay()
    ${names.map((name) => `${name} = draw`).join('\n    ')}
}
`
      : 'package main\n'
  );
  writeFileSync(progress, '');
  run('go', ['build', '-o', binary, file, ...library, replay, bindings]);
  const stdout = executeWithRandomFixture(binary, [], execution, {
    UT_NATIVE_RANDOM_PROGRESS: progress,
  });
  if (
    readFileSync(progress, 'utf8') !==
    '+'.repeat(execution.randomDraws.values.length)
  ) {
    throw new Error('program stopped with unused random draws');
  }
  return stdout;
}
