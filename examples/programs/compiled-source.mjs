import { readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export function runAdaSource(file, execution, dependencies) {
  const { run, executeNativeReplay, compileNativeRandomDriver } = dependencies;
  const binary = `${file}.out`;
  const replay = execution?.randomDraws;
  const options = /^\s*#if UT_REPLAY_RANDOM then\s*$/mu.test(
    readFileSync(file, 'utf8')
  )
    ? [`-gnateDUT_REPLAY_RANDOM=${replay ? 'True' : 'False'}`]
    : [];
  run(
    'gnatmake',
    [
      '-q',
      '-gnat2022',
      '-gnatwa',
      '-gnatwe',
      ...options,
      '-o',
      binary,
      file,
      ...(replay ? ['-largs', compileNativeRandomDriver(file)] : []),
    ],
    { cwd: dirname(file) }
  );
  return executeNativeReplay(file, binary, [], execution);
}

export function runRustSource(file, execution, dependencies) {
  const { run, executeNativeReplay, compileNativeRandomDriver } = dependencies;
  const binary = `${file}.out`;
  const replay = execution?.randomDraws
    ? [
        '--cfg',
        'ut_replay_random',
        '-C',
        `link-arg=${compileNativeRandomDriver(file)}`,
        // rustc places link-arg objects after its own -lc. Resolve the
        // GCC driver's atomics and stack guard after the object on Linux.
        ...(process.platform === 'linux'
          ? ['-C', 'link-arg=-lgcc', '-C', 'link-arg=-lc']
          : []),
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
  const system = [];
  if (
    library.length &&
    /\b(?:thread_start|tcp_(?:listen|connect))\(/iu.test(
      readFileSync(file, 'utf8')
    )
  ) {
    const folder = fileURLToPath(
      new URL('../../common-library/', import.meta.url)
    );
    const object = file + '.o';
    run('cc', [
      '-std=c11',
      '-pthread',
      '-c',
      join(folder, 'fortran_system.c'),
      '-o',
      object,
    ]);
    system.push(join(folder, 'fortran_system.f90'), object, '-pthread');
  }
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
      ...system,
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
        // FPC invokes ld directly. GCC can emit out-of-line atomics on
        // AArch64, so resolve the replay object's symbols after the object.
        ...(process.platform === 'linux'
          ? [`-k${run('gcc', ['-print-libgcc-file-name']).trim()}`]
          : []),
      ]
    : [];
  run('fpc', ['-v0', '-Sew', `-o${binary}`, ...replay, file], {
    cwd: dirname(file),
  });
  return executeNativeReplay(file, binary, [], execution);
}

export function runZigSource(zig, file, execution, dependencies) {
  const { run, executeNativeReplay, compileNativeRandomDriver } = dependencies;
  const directory = dirname(file);
  const cache = [
    '--cache-dir',
    join(directory, 'zig-cache'),
    '--global-cache-dir',
    join(dirname(directory), 'zig-global-cache'),
  ];
  if (execution?.onCompiled && !execution.randomDraws) {
    const binary = `${file}.out`;
    run(zig, ['build-exe', file, '-j1', ...cache, `-femit-bin=${binary}`]);
    return executeNativeReplay(file, binary, [], execution);
  }
  if (!execution?.randomDraws) {
    return executeNativeReplay(
      file,
      zig,
      ['run', file, '-j1', ...cache, '--'],
      execution
    );
  }
  const binary = `${file}.out`;
  const wrapper = join(directory, 'ut-replay-main.zig');
  writeFileSync(
    wrapper,
    `extern "c" fn ut_host_random_below(limit: u64) u64;

pub fn utReplayRandomBelow(limit: i64) i64 {
    return @intCast(ut_host_random_below(@intCast(limit)));
}

pub const main = @import(${JSON.stringify(basename(file))}).main;
`
  );
  run(zig, [
    'build-exe',
    wrapper,
    compileNativeRandomDriver(file),
    '-lc',
    '-j1',
    ...cache,
    `-femit-bin=${binary}`,
  ]);
  return executeNativeReplay(file, binary, [], execution);
}
