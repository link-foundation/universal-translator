import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { withRandomProgress } from './random-progress.mjs';

const driver = fileURLToPath(
  new URL('./drivers/replay-random.dart', import.meta.url)
);

export function runDartSource(
  file,
  execution,
  { execute, executeWithRandomFixture }
) {
  if (!execution?.randomDraws) {
    return execute('dart', ['run', file], execution);
  }
  const directory = dirname(file);
  const source = readFileSync(file, 'utf8');
  const names = [
    ...source.matchAll(
      /^int Function\(int\) (ut_random_below\d*) = \1_math\.Random\(\)\.nextInt;$/gmu
    ),
  ].map(([, name]) => name);
  const progress = join(directory, 'random-progress');
  if (names.length) {
    const subject = 'replay-subject.dart';
    const replay = 'replay-random.dart';
    writeFileSync(join(directory, subject), source);
    copyFileSync(driver, join(directory, replay));
    writeFileSync(
      file,
      `import '${subject}' as program;
import '${replay}';

Future<void> main(List<String> args) async {
    final draw = loadRandomReplay();
    ${names.map((name) => `program.${name} = draw;`).join('\n    ')}
    final Function entry = program.main;
    await Function.apply(entry, entry is Function(List<String>) ? [args] : []);
}
`
    );
  }
  return withRandomProgress(progress, execution.randomDraws, (env) =>
    executeWithRandomFixture('dart', ['run', file], execution, env)
  );
}
