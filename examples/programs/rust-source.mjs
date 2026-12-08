export function runRustSource(file, execution, dependencies) {
  const { run, executeNativeReplay, compileNativeRandomDriver } = dependencies;
  const binary = `${file}.out`;
  const replay = execution?.randomDraws
    ? [
        '--cfg',
        'ut_replay_random',
        '-C',
        `link-arg=${compileNativeRandomDriver(file)}`,
      ]
    : [];
  run('rustc', ['-o', binary, ...replay, file]);
  return executeNativeReplay(file, binary, [], execution);
}
