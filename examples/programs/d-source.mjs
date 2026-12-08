import { dirname } from 'node:path';

export function runDSource(
  tool,
  file,
  library,
  execution,
  { run, executeNativeReplay, compileNativeRandomDriver }
) {
  const binary = `${file}.out`;
  const ldc = tool.endsWith('ldc2');
  const output = ldc
    ? ['-w', `-of=${binary}`]
    : ['-Wall', '-Werror', '-o', binary];
  const replay = execution?.randomDraws
    ? [
        ldc ? '--d-version=UT_REPLAY_RANDOM' : '-fversion=UT_REPLAY_RANDOM',
        compileNativeRandomDriver(file),
      ]
    : [];
  run(tool, [...output, file, ...library, ...replay], { cwd: dirname(file) });
  return executeNativeReplay(file, binary, [], execution);
}
