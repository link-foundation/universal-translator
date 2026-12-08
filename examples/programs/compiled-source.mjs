import { readFileSync } from 'node:fs';
import { dirname } from 'node:path';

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

export function runFortranSource(file, library, execution, dependencies) {
  const { run, executeNativeReplay, compileNativeRandomDriver } = dependencies;
  const binary = `${file}.out`;
  const replay = execution?.randomDraws
    ? ['-DUT_REPLAY_RANDOM', compileNativeRandomDriver(file)]
    : [];
  const usePreprocessor =
    replay.length > 0 ||
    /^#ifdef UT_REPLAY_RANDOM\s*$/mu.test(readFileSync(file, 'utf8'));
  run(
    'gfortran',
    [
      '-std=f2018',
      '-Wall',
      '-Werror',
      ...(usePreprocessor ? ['-cpp'] : []),
      '-o',
      binary,
      ...library,
      file,
      ...replay,
    ],
    { cwd: dirname(file) }
  );
  return executeNativeReplay(file, binary, [], execution);
}

export function runPascalSource(file, execution, dependencies) {
  const { run, executeNativeReplay, compileNativeRandomDriver } = dependencies;
  const binary = `${file}.out`;
  const replay = execution?.randomDraws
    ? [
        '-dUT_REPLAY_RANDOM',
        `-Fl${dirname(run('gcc', ['-print-file-name=crtbegin.o']).trim())}`,
        `-k${compileNativeRandomDriver(file)}`,
      ]
    : [];
  run('fpc', ['-v0', '-Sew', `-o${binary}`, ...replay, file], {
    cwd: dirname(file),
  });
  return executeNativeReplay(file, binary, [], execution);
}
