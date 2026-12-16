#!/usr/bin/env node
// Translate every program in this folder into every grammar language, run
// the original and each translation with the native toolchain, and compare
// standard output and any declared written files. Languages whose toolchain is missing are reported as
// skipped, never as passed.
//
//   node examples/programs/verify-native.mjs [--require-all]
//     [--common-library] [--tasks=task,task] [--translator=path] [language ...]
//     [--target-group=jvm-dotnet|other]
//
// --require-all turns a missing toolchain into a failure. --common-library
// translates with the common library route and copies the library file from
// common-library/ next to each program. LUA names the Lua
// interpreter when it is not called lua, OBJC_CC and OBJC_FLAGS the
// Objective-C compiler when it is not gcc, DC the D compiler when it is not
// gdc. The checks run in parallel worker
// processes, one per CPU unless --jobs=N says otherwise; the targets of each
// task are dealt to the workers in turn (--shard=K/N).
// The target groups split the five costly compiler targets from the rest;
// omitting the group still checks every target. NATIVE_DEBUG=1 prints each
// successful pair's elapsed translation, compile and execution time.

import { spawn, spawnSync } from 'node:child_process';
import {
  copyFileSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  rmSync,
} from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bunRuntime, javascriptRuntime } from './javascript-runtime.mjs';
import { runDSource } from './d-source.mjs';
import {
  runAdaSource,
  runFortranSource,
  runPascalSource,
  runRustSource,
  runZigSource,
} from './compiled-source.mjs';
import { runDartSource } from './dart-source.mjs';
import { runDotNetSource } from './dotnet-source.mjs';
import { runGoSource } from './go-source.mjs';
import { runGroovy, runJava, runKotlin, runScala } from './java-source.mjs';
import { withRandomProgress } from './random-progress.mjs';
import { createRocqRunner } from './rocq-source.mjs';
import { createSqliteRunner } from './sqlite-source.mjs';
import { runSwiftSource, swiftOneRunner } from './swift-source.mjs';
import { rCommonLibraryPath } from '../../js/src/formal/common-library.js';
import {
  adjacentLibraryModules,
  usesContractLibrary,
} from './contract-libraries.mjs';
import { jvmClassLaunchInfo } from '../../js/src/formal/machine-reader-jvm-class.js';
import { createGrammarTranslator } from '../../js/src/translator.js';
import {
  compareExecution,
  ioFixtures,
  isRandomDrawFixture,
  observeFiles,
  prepareExecution,
} from './io-fixtures.mjs';

const folder = dirname(fileURLToPath(import.meta.url));
const translator = createGrammarTranslator();

// The common library implementation of each language.
export const libraryFiles = {
  javascript: ['common-library.mjs', 'common-library.cjs'],
  typescript: [
    'common-library.ts',
    'common-library.mjs',
    'common-library.d.mts',
  ],
  python: 'common_library.py',
  ruby: 'common_library.rb',
  lua: 'common_library.lua',
  php: 'common_library.php',
  c: 'common_library.h',
  cpp: 'common_library.hpp',
  csharp: 'CommonLibrary.cs',
  java: 'CommonLibrary.java',
  go: 'common_library.go',
  rust: 'common_library.rs',
  kotlin: 'CommonLibrary.kt',
  swift: 'CommonLibrary.swift',
  perl: 'common_library.pl',
  dart: 'common_library.dart',
  scala: 'CommonLibrary.scala',
  julia: 'common_library.jl',
  r: 'common_library.R',
  groovy: 'CommonLibrary.groovy',
  objc: 'CommonLibrary.h',
  nim: 'common_library.nim',
  d: 'common_library.d',
  pascal: 'CommonLibrary.pas',
  fortran: 'common_library.f90',
  // A package specification and its body.
  ada: ['common_library.ads', 'common_library.adb'],
  vb: 'CommonLibrary.vb',
  bash: 'common_library.sh',
  matlab: 'common_library.m',
  zig: 'common_library.zig',
  lean: 'CommonLibrary.lean',
  rocq: ['common_library.v', 'common_library_io.v', 'rocq_host_io.ml'],
  gml: 'common_library.gml',
};
const libraryFolder = join(folder, '..', '..', 'common-library');

function copyLibraries(directory, target) {
  return [libraryFiles[target]]
    .flat()
    .filter(Boolean)
    .map((name) => {
      const copy = join(directory, name);
      copyFileSync(join(libraryFolder, name), copy);
      return copy;
    });
}

export const extensions = {
  javascript: '.js',
  typescript: '.ts',
  python: '.py',
  ruby: '.rb',
  lua: '.lua',
  php: '.php',
  c: '.c',
  cpp: '.cpp',
  csharp: '.cs',
  java: '.java',
  go: '.go',
  rust: '.rs',
  kotlin: '.kt',
  swift: '.swift',
  perl: '.pl',
  dart: '.dart',
  scala: '.scala',
  julia: '.jl',
  r: '.R',
  groovy: '.groovy',
  objc: '.m',
  nim: '.nim',
  d: '.d',
  pascal: '.pas',
  fortran: '.f90',
  ada: '.adb',
  vb: '.vb',
  bash: '.sh',
  // .m is Objective-C's; Octave runs a script with any extension.
  matlab: '.matlab',
  zig: '.zig',
  lean: '.lean',
  rocq: '.v',
  gml: '.gml',
  nasm: '.asm',
  gas: '.s',
  arm64: '.arm64',
  cil: '.il',
  jvm: '.j',
  llvm: '.ll',
  wat: '.wat',
};

const costlyTargets = new Set(['kotlin', 'scala', 'csharp', 'groovy', 'vb']);

// Derive the complement from the full list so a new target is checked by CI
// without having to update a second list in the workflow.
export function selectTargets({
  targets = Object.keys(extensions),
  group,
  commonLibrary = false,
} = {}) {
  if (group !== undefined && !['jvm-dotnet', 'other'].includes(group)) {
    throw new Error(
      `Unknown target group: ${group}; expected jvm-dotnet or other`
    );
  }
  for (const target of targets) {
    if (!Object.hasOwn(extensions, target)) {
      throw new Error(`Unknown native target: ${target}`);
    }
  }
  return targets.filter(
    (target) =>
      (!group || costlyTargets.has(target) === (group === 'jvm-dotnet')) &&
      (!commonLibrary || libraryFiles[target])
  );
}

function debugTiming(label, started) {
  if (process.env.NATIVE_DEBUG === '1') {
    console.error(`TIME ${label}: ${Date.now() - started}ms`);
  }
}

// Machine targets need an assembler. ILASM names the ilasm executable and
// JASMIN_CLASSPATH the Jasmin jar (with java_cup) when they are not on PATH.
const ilasm = process.env.ILASM || 'ilasm';
// Without JASMIN_CLASSPATH the jasmin command (Debian jasmin-sable) is used.
const jasmin = process.env.JASMIN_CLASSPATH;
// LLI runs LLVM IR, WAT2WASM assembles WebAssembly text (see run-wasm.mjs),
// and ARM64_CC with ARM64_RUN build and run AArch64 assembly on other hosts.
const lli = process.env.LLI || 'lli';
const wat2wasm = process.env.WAT2WASM || 'wat2wasm';
const arm64 = process.arch === 'arm64';
const arm64Cc =
  process.env.ARM64_CC || (arm64 ? 'gcc' : 'aarch64-linux-gnu-gcc');
const arm64Run = process.env.ARM64_RUN || 'qemu-aarch64';
const lua = process.env.LUA || 'lua';
const d = process.env.DC || 'gdc';
const nim = process.env.NIM || 'nim';
const objc = process.env.OBJC_CC || 'gcc';
const objpakBuild = join(folder, '../../experiments/build-objpak.sh');
const octave = process.env.OCTAVE || 'octave';
const zig = process.env.ZIG || 'zig';
const lean = process.env.LEAN || 'lean';
const ogm = process.env.OGM || 'ogm';
const objcFlags = (process.env.OBJC_FLAGS ?? '').split(' ').filter(Boolean);

const run = (command, args, { observeStderr, ...options } = {}) => {
  const result = spawnSync(command, args, {
    encoding: 'utf8',
    timeout: 120000,
    ...options,
  });
  if (result.status !== 0) {
    const diagnostics = [result.stderr, result.stdout]
      .filter(Boolean)
      .join('\n');
    throw new Error(
      `${command} ${args.join(' ')} failed:\n${diagnostics || result.error}`
    );
  }
  observeStderr?.(result.stderr);
  return result.stdout;
};

export function assembleJvm(file, directory) {
  return jasmin
    ? run('java', ['-cp', jasmin, 'jasmin.Main', '-d', directory, file])
    : run('jasmin', ['-d', directory, file]);
}

export function compileJvmHostFixture(file, directory) {
  return run('javac', [
    '--release',
    '11',
    '-g:none',
    '-d',
    directory,
    join(libraryFolder, 'MachineHostIO.java'),
    file,
  ]);
}

function compileMachineHost(directory, { replay = false } = {}) {
  const sources = [join(libraryFolder, 'MachineHostIO.java')];
  if (replay) {
    sources.push(join(folder, 'drivers', 'ReplayJvmRandom.java'));
  }
  run('javac', ['-d', directory, ...sources]);
}

function runJvmClass(directory, className, execution, options) {
  const fixture = execution?.randomDraws;
  const target = fixture
    ? [
        'ReplayJvmRandom',
        className,
        String(fixture.bound),
        fixture.values.join(','),
      ]
    : [className];
  return execute('java', ['-cp', directory, ...target], execution, options);
}

const nativeMachineTargets = ['nasm', 'gas', 'arm64', 'llvm'];
const compiledMachines = [...nativeMachineTargets, 'jvm', 'jvm-class', 'cil'];
const cFamilyTargets = ['c', 'cpp', 'objc'];
const nativeRandomDriver = join(folder, 'drivers', 'replay-random-native.c');
const cRandomReplayArgs = (execution) =>
  execution?.randomDraws ? ['-DUT_REPLAY_RANDOM', nativeRandomDriver] : [];

function compileNativeRandomDriver(file) {
  const object = `${file}.replay.o`;
  run('gcc', ['-std=c11', '-c', nativeRandomDriver, '-o', object]);
  return object;
}

function machineHostSources(file, execution) {
  const source = readFileSync(file, 'utf8');
  const sources =
    /^\s*(?:extern ut_host_|(?:call|jmp) ut_host_\w+@PLT|bl ut_host_|declare \w+ @ut_host_)/m.test(
      source
    )
      ? [join(libraryFolder, 'machine_host_io.c')]
      : [];
  return [...cRandomReplayArgs(execution), ...sources];
}

const execute = (command, args, execution, options) => {
  execution?.onCompiled?.((next) => execute(command, args, next, options));
  return execution
    ? run(command, [...args, ...execution.args], {
        ...options,
        cwd: execution.cwd,
        input: execution.input,
        observeStderr: execution.observeStderr,
      })
    : run(command, args, options);
};

function executeWithRandomFixture(command, args, execution, replayEnv) {
  const fixture = execution?.randomDraws;
  const options = fixture
    ? {
        env: {
          ...process.env,
          UT_NATIVE_RANDOM_BOUND: String(fixture.bound),
          UT_NATIVE_RANDOM_VALUES: fixture.values.join(','),
          ...replayEnv,
        },
      }
    : undefined;
  return execute(command, args, execution, options);
}

function executeNativeReplay(file, command, args, execution, replayEnv) {
  if (!execution?.randomDraws) {
    return execute(command, args, execution, { env: replayEnv });
  }
  const progress = join(dirname(file), 'random-progress');
  return withRandomProgress(progress, execution.randomDraws, (env) =>
    executeWithRandomFixture(command, args, execution, { ...replayEnv, ...env })
  );
}
const compiledReplay = { run, executeNativeReplay, compileNativeRandomDriver };

function runPhp(tool, args, file, execution) {
  const replay = execution?.randomDraws
    ? [
        '-d',
        `auto_prepend_file=${join(folder, 'drivers', 'replay-random.php')}`,
      ]
    : [];
  return executeWithRandomFixture(tool, [...args, ...replay, file], execution);
}

function runScriptWithRandomProgress(
  tool,
  file,
  execution,
  replay,
  options = {}
) {
  if (!execution?.randomDraws) {
    return execute(
      tool,
      [...(replay.defaultArgs ?? []), file],
      execution,
      options
    );
  }
  const progress = join(dirname(file), 'random-progress');
  return withRandomProgress(progress, execution.randomDraws, (env) =>
    executeWithRandomFixture(tool, [...(replay.args ?? []), file], execution, {
      ...options.env,
      ...replay.env,
      ...env,
    })
  );
}

function runRandomReplay(tool, args, execution, driver, file, options) {
  if (!execution?.randomDraws) {
    return execute(tool, [...args, file], execution, options);
  }
  const { randomDraws } = execution;
  const fixture =
    driver === 'replay-random.lua'
      ? [String(randomDraws.bound), randomDraws.values.join(',')]
      : [JSON.stringify(randomDraws)];
  return execute(
    tool,
    [...args, join(folder, 'drivers', driver), file, ...fixture],
    execution,
    { ...options, timeout: 10_000 }
  );
}

function runTypeScript(file, _library, execution) {
  if (bunRuntime) {
    return runRandomReplay(
      javascriptRuntime,
      [],
      execution,
      'replay-random.mjs',
      file
    );
  }
  const args = ['run', '--quiet'];
  if (execution) {
    const readPaths = execution.randomDraws
      ? [execution.cwd, dirname(file)]
      : [execution.cwd];
    args.push(
      `--allow-read=${readPaths.join(',')}`,
      `--allow-write=${execution.cwd}`
    );
  }
  return runRandomReplay('deno', args, execution, 'replay-random.mjs', file);
}

const runLua = (tool, file, execution) =>
  runRandomReplay(tool, [], execution, 'replay-random.lua', file, {
    env: { ...process.env, LUA_PATH: `${dirname(file)}/?.lua;;` },
  });

function runWebAssembly(tool, file, execution, options) {
  if (execution?.randomDraws) {
    return runRandomReplay(
      tool,
      [],
      execution,
      'replay-random-wasm.mjs',
      file,
      options
    );
  }
  return execute(
    tool,
    [join(folder, 'run-wasm.mjs'), file],
    execution,
    options
  );
}

export function available(command) {
  if (command === 'jasmin' && jasmin) {
    return available('java');
  }
  return spawnSync('sh', ['-c', `command -v "${command}"`]).status === 0;
}

// The installed .NET is asked for its version once per worker.
let framework;
const dotnetFramework = () =>
  (framework ??= `net${run('dotnet', ['--version']).split('.')[0]}.0`);

const dotnet = (file, library, execution, languageVersion) =>
  runDotNetSource(file, library, execution, languageVersion, {
    framework: dotnetFramework(),
    run,
    execute,
    executeWithRandomFixture,
  });

// How to run a single source file in each language.
export const runners = {
  javascript: {
    tool: javascriptRuntime,
    run: (file, _library, execution) =>
      runRandomReplay(
        javascriptRuntime,
        [],
        execution,
        'replay-random.mjs',
        file
      ),
  },
  typescript: {
    tool: bunRuntime ? 'bun' : 'deno',
    run: runTypeScript,
  },
  python: {
    tool: 'python3',
    run: (file, _library, execution) =>
      runRandomReplay('python3', [], execution, 'replay-random.py', file),
  },
  ruby: {
    tool: 'ruby',
    run: (file, _library, execution) =>
      runRandomReplay('ruby', [], execution, 'replay-random.rb', file),
  },
  // Lua's require searches LUA_PATH, so the program's folder is added.
  lua: {
    tool: lua,
    run: (file, _library, execution) => runLua(lua, file, execution),
  },
  php: {
    tool: 'php',
    run: (file, _library, execution) => runPhp('php', [], file, execution),
  },
  c: {
    tool: 'gcc',
    run: (file, _library, execution) => (
      run('gcc', [
        '-std=c11',
        '-Wall',
        '-Werror',
        '-o',
        `${file}.out`,
        file,
        ...cRandomReplayArgs(execution),
      ]),
      executeNativeReplay(file, `${file}.out`, [], execution)
    ),
  },
  cpp: {
    tool: 'g++',
    run: (file, _library, execution) => (
      run('g++', [
        '-std=c++17',
        '-Wall',
        '-Werror',
        '-o',
        `${file}.out`,
        file,
        ...cRandomReplayArgs(execution),
      ]),
      executeNativeReplay(file, `${file}.out`, [], execution)
    ),
  },
  go: {
    tool: 'go',
    run: (file, library, execution) =>
      runGoSource(file, library, execution, {
        run,
        execute,
        executeWithRandomFixture,
      }),
  },
  rust: {
    tool: 'rustc',
    run: (file, _library, execution) =>
      runRustSource(file, execution, compiledReplay),
  },
  java: {
    tool: 'java',
    run: (file, library, execution) =>
      runJava('java', file, library, execution, { run, execute }),
  },
  kotlin: {
    tool: 'kotlinc',
    run: (file, library, execution) =>
      runKotlin(file, library, execution, { run, execute }),
  },
  swift: {
    tool: 'swiftc',
    run: (file, library, execution) =>
      runSwiftSource(file, library, execution, {
        run,
        execute,
        executeWithRandomFixture,
      }),
  },
  // Perl and R find the library relative to the working folder.
  perl: {
    tool: 'perl',
    run: (file, _library, execution) =>
      runScriptWithRandomProgress(
        'perl',
        file,
        execution,
        {
          defaultArgs: ['-I', dirname(file)],
          args: [
            '-I',
            dirname(file),
            '-I',
            join(folder, 'drivers'),
            '-MReplayPerlRandom',
          ],
        },
        { cwd: dirname(file) }
      ),
  },
  dart: {
    tool: 'dart',
    run: (file, _library, execution) =>
      runDartSource(file, execution, { execute, executeWithRandomFixture }),
  },
  // Both the Scala 2 runner and Scala 3's command line run a single file.
  scala: {
    tool: 'scala',
    run: (file, library, execution) =>
      runScala('scalac', file, library, execution, { run, execute }),
  },
  julia: {
    tool: 'julia',
    run: (file, _library, execution) =>
      runScriptWithRandomProgress('julia', file, execution, {
        defaultArgs: ['--startup-file=no'],
        args: [
          '--startup-file=no',
          join(folder, 'drivers', 'replay-random.jl'),
        ],
      }),
  },
  r: {
    tool: 'Rscript',
    run: (file, _library, execution) =>
      runScriptWithRandomProgress(
        'Rscript',
        file,
        execution,
        { env: { R_PROFILE_USER: join(folder, 'drivers', 'replay-random.R') } },
        {
          cwd: dirname(file),
          env: {
            ...process.env,
            [rCommonLibraryPath]: join(dirname(file), libraryFiles.r),
          },
        }
      ),
  },
  groovy: {
    tool: 'groovy',
    run: (file, _library, execution) =>
      runGroovy(file, execution, { run, execute }),
  },
  // GCC's Objective-C front end (gobjc) brings the GNU runtime headers.
  // OBJC_CC and OBJC_FLAGS choose another compiler, such as clang with
  // -fobjc-runtime=gcc and the runtime headers on its include path.
  objc: {
    tool: objc,
    run: (file, _library, execution) => {
      if (
        (execution && !execution.randomDraws) ||
        /^\s*#\s*(?:include|import)\s+(?:<objpak\.h>|"objpak\.h")/mu.test(
          readFileSync(file, 'utf8')
        )
      ) {
        const prefix = run('bash', [objpakBuild]).trim();
        const env = {
          ...process.env,
          PATH: `${prefix}/bin:${process.env.PATH}`,
        };
        const replay = [];
        if (execution?.randomDraws) {
          replay.push('-DUT_REPLAY_RANDOM', compileNativeRandomDriver(file));
        }
        run(
          'objc',
          [
            '-q',
            '-U_FORTIFY_SOURCE',
            '-D_FORTIFY_SOURCE=0',
            '-O0',
            file,
            ...replay,
            '-o',
            `${file}.out`,
          ],
          { cwd: dirname(file), env }
        );
        return executeNativeReplay(file, `${file}.out`, [], execution, env);
      }
      run(objc, [
        ...objcFlags,
        '-x',
        'objective-c',
        // GCC compiles Objective-C as C89 unless told otherwise, which
        // rejects declarations in for-loop headers.
        '-std=gnu11',
        '-Wall',
        '-Werror',
        '-o',
        `${file}.out`,
        file,
        ...cRandomReplayArgs(execution),
      ]);
      return executeNativeReplay(file, `${file}.out`, [], execution);
    },
  },
  // Nim finds the copied common library beside the program.
  nim: {
    tool: nim,
    run: (file, _library, execution) => {
      const binary = `${file}.out`;
      const replay = execution?.randomDraws
        ? [
            '--define:utReplayRandom',
            `--passL:${compileNativeRandomDriver(file)}`,
          ]
        : [];
      run(
        nim,
        [
          'c',
          '--hints:off',
          '--warningAsError:User:on',
          ...replay,
          `--nimcache:${dirname(file)}/nimcache`,
          `--out:${binary}`,
          file,
        ],
        { cwd: dirname(file) }
      );
      return execution?.randomDraws
        ? executeNativeReplay(file, binary, [], execution)
        : execute(binary, [], execution, { cwd: dirname(file) });
    },
  },
  d: {
    tool: d,
    run: (file, library, execution) =>
      runDSource(d, file, library, execution, {
        run,
        executeNativeReplay,
        compileNativeRandomDriver,
      }),
  },
  // Free Pascal finds the CommonLibrary unit beside the program.
  pascal: {
    tool: 'fpc',
    run: (file, _library, execution) =>
      runPascalSource(file, execution, compiledReplay),
  },
  // The common library module is compiled before the program that uses it.
  fortran: {
    tool: 'gfortran',
    run: (file, library, execution) =>
      runFortranSource(file, library, execution, compiledReplay),
  },
  // GNAT finds Common_Library beside the main procedure in main.adb.
  ada: {
    tool: 'gnatmake',
    run: (file, _library, execution) =>
      runAdaSource(file, execution, compiledReplay),
  },
  csharp: { tool: 'dotnet', run: dotnet },
  vb: { tool: 'dotnet', run: dotnet },
  bash: {
    tool: 'bash',
    run: (file, _library, execution) =>
      runScriptWithRandomProgress('bash', file, execution, {
        env: { BASH_ENV: join(folder, 'drivers', 'replay-random.sh') },
      }),
  },
  // OCTAVE names the Octave interpreter when it is not on PATH; the common
  // library is sourced from the working folder.
  matlab: {
    tool: octave,
    run: (file, _library, execution) => {
      const args = ['--no-gui', '--quiet', '--norc'];
      return runScriptWithRandomProgress(
        octave,
        file,
        execution,
        {
          defaultArgs: args,
          args: [...args, '--path', join(folder, 'drivers')],
        },
        { cwd: dirname(file) }
      );
    },
  },
  // ZIG names the Zig compiler when it is not on PATH. The programs of a
  // shard share one global cache, so its runtime support is built once;
  // @import finds the common library beside the program.
  zig: {
    tool: zig,
    run: (file, _library, execution) =>
      runZigSource(zig, file, execution, compiledReplay),
  },
  // LEAN names the Lean 4 executable when it is not on PATH. The common
  // library is compiled beside the program, where LEAN_PATH finds it. A
  // loop variable that the body never reads is not worth a warning.
  lean: {
    tool: lean,
    run: (file, library, execution) => {
      const options = {
        cwd: dirname(file),
        env: { ...process.env, LEAN_PATH: dirname(file) },
      };
      if (library.length > 0) {
        run(lean, ['-o', 'CommonLibrary.olean', 'CommonLibrary.lean'], options);
      }
      const args = ['-Dlinter.unusedVariables=false', '--run'];
      return runScriptWithRandomProgress(
        lean,
        file,
        execution,
        { defaultArgs: args, args },
        options
      );
    },
  },
  rocq: createRocqRunner({ run, execute, executeNativeReplay }),
  // The repository has no pinned GML engine and project runner installed.
  gml: { unavailable: 'No configured native runtime for GML' },
  nasm: {
    tool: 'nasm',
    run: (file, _libraries, io) => (
      run('nasm', ['-f', 'elf64', '-o', `${file}.o`, file]),
      run('gcc', [
        '-o',
        `${file}.out`,
        `${file}.o`,
        ...machineHostSources(file, io),
      ]),
      executeNativeReplay(file, `${file}.out`, [], io)
    ),
  },
  gas: {
    tool: 'gcc',
    run: (file, _libraries, io) => (
      run('gcc', ['-o', `${file}.out`, file, ...machineHostSources(file, io)]),
      executeNativeReplay(file, `${file}.out`, [], io)
    ),
  },
  arm64: {
    tool: arm64Cc,
    run: (file, _libraries, io) => (
      run(arm64Cc, [
        '-static',
        '-x',
        'assembler',
        '-o',
        `${file}.out`,
        file,
        '-x',
        'none',
        ...machineHostSources(file, io),
      ]),
      arm64
        ? executeNativeReplay(file, `${file}.out`, [], io)
        : executeNativeReplay(file, arm64Run, [`${file}.out`], io)
    ),
  },
  cil: {
    tool: ilasm,
    run: (file, _libraries, io) => {
      const cwd = dirname(file);
      const assembly = join(cwd, 'Program.dll');
      const host = join(cwd, 'MachineHostIO.dll');
      const replay = Boolean(io?.randomDraws);
      if (
        replay ||
        readFileSync(file, 'utf8').includes('.assembly extern MachineHostIO')
      ) {
        const project = join(cwd, 'host');
        mkdirSync(project, { recursive: true });
        writeFileSync(
          join(project, 'MachineHostIO.csproj'),
          `<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>${dotnetFramework()}</TargetFramework></PropertyGroup></Project>`
        );
        copyFileSync(
          join(libraryFolder, 'MachineHostIO.cs'),
          join(project, 'MachineHostIO.cs')
        );
        if (replay) {
          copyFileSync(
            join(folder, 'drivers', 'ReplayDotNetRandom.cs'),
            join(project, 'ReplayDotNetRandom.cs')
          );
        }
        const output = join(project, 'out');
        run('dotnet', [
          'build',
          '-o',
          output,
          '--nologo',
          '-v',
          'quiet',
          '--disable-build-servers',
          ...(replay ? ['-p:DefineConstants=UT_REPLAY_RANDOM'] : []),
          project,
        ]);
        copyFileSync(join(output, 'MachineHostIO.dll'), host);
      }
      run(ilasm, ['-dll', '-quiet', `-output=${assembly}`, file]);
      const version = run('dotnet', ['--list-runtimes'])
        .split('\n')
        .filter((line) => line.startsWith('Microsoft.NETCore.App '))
        .at(-1)
        .split(' ')[1];
      writeFileSync(
        join(dirname(file), 'Program.runtimeconfig.json'),
        JSON.stringify({
          runtimeOptions: {
            tfm: dotnetFramework(),
            framework: { name: 'Microsoft.NETCore.App', version },
          },
        })
      );
      return executeWithRandomFixture('dotnet', [assembly], io, {
        DOTNET_STARTUP_HOOKS: host,
      });
    },
  },
  jvm: {
    tool: 'jasmin',
    run: (file, _libraries, io) => {
      const cwd = dirname(file);
      const source = readFileSync(file, 'utf8');
      const className = source
        .match(/^[ \t]*\.class[ \t]+([^\r\n;]+)/m)?.[1]
        .trim()
        .split(/\s+/)
        .at(-1);
      if (!/^[\w$]+(?:\/[\w$]+)*$/.test(className ?? '')) {
        throw new Error('Expected a Jasmin .class directive with a class name');
      }
      if (io?.randomDraws || source.includes('invokestatic MachineHostIO/')) {
        compileMachineHost(cwd, { replay: Boolean(io?.randomDraws) });
      }
      assembleJvm(file, cwd);
      return runJvmClass(cwd, className.replaceAll('/', '.'), io);
    },
  },
  llvm: {
    tool: lli,
    run: (file, _libraries, io) => {
      const sources = machineHostSources(file, io);
      if (sources.length === 0) {
        return execute(lli, [file], io);
      }
      const runtime = join(dirname(file), 'machine_host_io.so');
      run('gcc', ['-shared', '-fPIC', '-o', runtime, ...sources]);
      return executeNativeReplay(file, lli, [`--dlopen=${runtime}`, file], io);
    },
  },
  wat: {
    tool: wat2wasm,
    run: (file, _libraries, io) => runWebAssembly(javascriptRuntime, file, io),
  },
  sql: createSqliteRunner({
    run,
    executeNativeReplay,
    source: join(libraryFolder, 'sqlite_random.c'),
    replayArgs: cRandomReplayArgs,
  }),
};

function editionRunner(tool, extension, probe, version, runSource) {
  let verified = false;
  return {
    tool,
    extension,
    run(file, library, execution) {
      if (!verified) {
        const reported = run(tool, probe).trim();
        const matches =
          typeof version === 'string'
            ? reported === version
            : version.test(reported);
        if (!matches) {
          throw new Error(`${tool} must report ${version}, got ${reported}`);
        }
        verified = true;
      }
      return runSource(tool, file, execution, library);
    },
  };
}

const pythonEdition = (version) =>
  editionRunner(
    `python${version}`,
    '.py',
    ['-c', 'import sys; print("%d.%d" % sys.version_info[:2])'],
    version,
    (tool, file, execution) =>
      runRandomReplay(tool, [], execution, 'replay-random.py', file)
  );

function runOpenGml(file, _library, execution) {
  const replay = {
    env: {
      // Each decimal draw occupies ten characters, including leading zeroes.
      UT_NATIVE_RANDOM_VALUES: execution?.randomDraws?.values
        .map((value) => String(value).padStart(10, '0'))
        .join(''),
    },
  };
  if (!/\/dev\/std(?:out|err)/u.test(readFileSync(file, 'utf8'))) {
    return runScriptWithRandomProgress(ogm, file, execution, replay);
  }
  // OpenGML can reopen POSIX pipes through /dev/stdout and /dev/stderr.
  // Relay both pipes to the native observer's socket descriptors.
  const shell =
    'exec 3>&2; exec "$@" > >(exec cat) 2> >(exec cat >&3 3>&-) 3>&-';
  const args = ['-c', shell, 'bash', ogm];
  return runScriptWithRandomProgress('bash', file, execution, {
    ...replay,
    args,
    defaultArgs: args,
  });
}

const observationRunners = {
  'swift@1': swiftOneRunner({ run, execute, executeWithRandomFixture }),
  // OpenGML's headless script profile writes directly to stdout.
  gml: { tool: ogm, run: runOpenGml },
  'javascript@es5': editionRunner(
    'node-es5',
    '.js',
    ['-p', 'process.version.split(".").slice(0, 2).join(".")'],
    'v0.10',
    (tool, file, execution) =>
      runRandomReplay(tool, [], execution, 'replay-random.cjs', file)
  ),
  'php@5': editionRunner(
    'php5',
    '.php',
    ['-n', '-r', 'echo PHP_MAJOR_VERSION;'],
    '5',
    (tool, file, execution) => runPhp(tool, ['-n'], file, execution)
  ),
  'csharp@5': {
    tool: 'dotnet',
    extension: '.cs',
    run: (file, library, execution) => dotnet(file, library, execution, '5'),
  },
  'java@1.4': editionRunner(
    'java-1.4',
    '.java',
    ['-version'],
    /Engine: Interpreter +Version: 1\.1\.8 +Java Version: 1\.4\b/u,
    (tool, file, execution, library) =>
      runJava(tool, file, library, execution, { run, execute })
  ),
  'scala@2.9': editionRunner(
    'scalac-2.9',
    '.scala',
    ['-version'],
    /^Scala compiler version 2\.9\.\d+\b/u,
    (tool, file, execution, library) =>
      runScala(tool, file, library, execution, { run, execute })
  ),
  'python@2': pythonEdition('2.7'),
  'python@3.5': pythonEdition('3.5'),
  'python@3.12': pythonEdition('3.12'),
  'python@3.13': pythonEdition('3.13'),
  'lua@5.1': editionRunner(
    'lua5.1',
    '.lua',
    ['-e', 'io.write(_VERSION)'],
    'Lua 5.1',
    runLua
  ),
};

const binaryRunners = {
  wasm: {
    tool: 'node',
    prepare(_source, directory) {
      const file = join(directory, 'program.wasm');
      return {
        file,
        run: (execution) =>
          runWebAssembly('node', file, execution, {
            timeout: 30_000,
          }),
      };
    },
  },
  'jvm-class': {
    tool: 'java',
    prepare(source, directory) {
      const { entryPoint: name, usesMachineHost } = jvmClassLaunchInfo(source);
      const file = `${join(directory, ...name)}.class`;
      mkdirSync(dirname(file), { recursive: true });
      return {
        file,
        run(execution) {
          if (usesMachineHost || execution?.randomDraws) {
            compileMachineHost(directory, {
              replay: Boolean(execution?.randomDraws),
            });
          }
          return runJvmClass(directory, name.join('.'), execution, {
            timeout: 30_000,
          });
        },
      };
    },
  },
};

function hasFixtureIO({ input, args, files, written, stderr }) {
  return (
    input !== undefined ||
    stderr !== undefined ||
    args?.length ||
    Object.keys(files ?? {}).length ||
    written?.length
  );
}

function nativeSourceFile(target, runner, randomDraws) {
  const [base] = target.split('@');
  if (base === 'kotlin' && randomDraws) {
    return 'Main.kt';
  }
  return (
    {
      java: 'Main.java',
      swift: 'main.swift',
      ada: 'main.adb',
    }[base] ?? `program${runner.extension ?? extensions[target]}`
  );
}

function prepareContractExecution(binary, workdir, fixture, target) {
  const { randomDraws } = fixture;
  if (randomDraws === undefined) {
    return binary || hasFixtureIO(fixture)
      ? prepareExecution(workdir, fixture)
      : undefined;
  }
  if (!isRandomDrawFixture(randomDraws)) {
    throw new Error('malformed random draw fixture');
  }
  const [base] = target.split('@');
  if (
    ![
      'javascript',
      'csharp',
      'vb',
      'typescript',
      'python',
      'java',
      'kotlin',
      'groovy',
      'scala',
      'julia',
      'dart',
      'swift',
      'nim',
      'd',
      'rust',
      'fortran',
      'pascal',
      'ada',
      'zig',
      'matlab',
      'lean',
      'gml',
      'rocq',
      'sql',
      'bash',
      'go',
      'perl',
      'r',
      'php',
      'lua',
      'ruby',
      'wat',
      'wasm',
      ...compiledMachines,
      ...cFamilyTargets,
    ].includes(base)
  ) {
    throw new Error(`no native random replay for ${target}`);
  }
  return { ...prepareExecution(workdir, fixture), randomDraws };
}

function observeContractProcess(runProgram, execution, fixture, target) {
  if (fixture.stderr === undefined) {
    return { stdout: runProgram(execution) };
  }
  let stderr;
  const stdout = runProgram({
    ...execution,
    observeStderr(value) {
      stderr = value;
    },
  });
  if (typeof stderr !== 'string') {
    throw new Error(`No native stderr observation for ${target}`);
  }
  return { stdout, stderr };
}

// Run a reviewed conformance program with the same toolchains as the
// existing native translation checks. A missing runtime fails the caller.
export function observeProgram(source, target, fixture) {
  return observeBatch(source, target, [fixture])[0];
}

// Only reuse a compiled launch for ordinary input cases. Random replay
// can change driver code and setup between runs, even with identical source.
export function observePrograms(source, target, fixtures) {
  const [base] = target.split('@');
  if (
    fixtures.length > 1 &&
    [
      ...compiledMachines,
      'lean',
      'rocq',
      'java',
      'scala',
      'kotlin',
      'csharp',
      'vb',
      'swift',
      'go',
      'rust',
      'nim',
      'd',
      'cpp',
    ].includes(base) &&
    fixtures.every((f) => !f.randomDraws && hasFixtureIO(f))
  ) {
    return observeBatch(source, target, fixtures);
  }
  return fixtures.map((f) => observeProgram(source, target, f));
}

function observeBatch(source, target, fixtures) {
  const [fixture] = fixtures;
  const binary = binaryRunners[target];
  const runner = binary ?? observationRunners[target] ?? runners[target];
  if (!runner || runner.unavailable || !available(runner.tool)) {
    throw new Error(
      runner?.unavailable ?? `No available native runner for ${target}`
    );
  }
  const [base] = target.split('@');
  const directory = mkdtempSync(join(tmpdir(), 'rosetta-native-'));
  try {
    const prepared = binary?.prepare(source, directory);
    const file =
      prepared?.file ??
      join(directory, nativeSourceFile(target, runner, fixture.randomDraws));
    writeFileSync(file, source);
    if (adjacentLibraryModules.has(base)) {
      copyLibraries(directory, base);
    }
    const library = usesContractLibrary(base, source)
      ? copyLibraries(directory, base)
      : [];
    let launch;
    return fixtures.map((sample, index) => {
      const workdir = join(directory, index === 0 ? 'files' : `files-${index}`);
      const execution = prepareContractExecution(
        binary,
        workdir,
        sample,
        target
      );
      if (fixtures.length > 1 && !launch) {
        execution.onCompiled = (runProgram) => {
          launch = runProgram;
        };
      }
      const runProgram =
        launch ??
        ((io) => (prepared ? prepared.run(io) : runner.run(file, library, io)));
      return {
        ...observeContractProcess(runProgram, execution, sample, target),
        files: observeFiles(workdir, sample),
      };
    });
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

const languageOf = (file) =>
  Object.keys(extensions).find((id) => extensions[id] === extname(file));

export const collectionTasks = new Set([
  'associative-array-creation',
  'associative-array-iteration',
  'stack',
  'queue-definition',
]);

const runtimeTasks = new Set(['concurrent-computing', 'sockets']);

// The JavaScript programs, formal-only fixtures and idiomatic hand-written versions.
export function programFiles({
  callables = true,
  collections = true,
  io = true,
  objects = true,
} = {}) {
  const listed = (directory) =>
    readdirSync(join(folder, directory))
      .filter((file) => languageOf(file) && !file.endsWith('.mjs'))
      .map((file) => ({
        path: join(folder, directory, file),
        file: join(directory, file),
        task: basename(file, extname(file)),
        language: languageOf(file),
      }));
  return [
    ...listed('.').filter(
      ({ task }) =>
        (collections || !collectionTasks.has(task)) &&
        (io || !ioFixtures.has(task))
    ),
    ...listed('hand-written'),
    ...listed('independent'),
    ...(callables ? listed('callables') : []),
    ...(objects ? listed('objects-and-concurrency') : []),
  ];
}

export function referencePrograms(options) {
  return programFiles(options).filter(
    ({ language, task }) => language === 'javascript' || runtimeTasks.has(task)
  );
}

/**
 * The shard that checks a (task, target) pair, by the position of each in
 * its list. The deal starts one shard further along for each task, so a
 * target is checked by every shard in turn: when the number of targets is
 * a multiple of the shards, a target always falls to the same shard, and
 * the slow compilers of a few targets then queue on one worker while the
 * others sit idle.
 */
export const shardOf = (taskIndex, targetIndex, shards) =>
  (taskIndex + targetIndex) % shards;

// Run the checks in `jobs` worker processes and stream their output.
function runShards(jobs) {
  const script = fileURLToPath(import.meta.url);
  const options = process.argv.slice(2);
  let failed = false;
  let pending = jobs;
  for (let shard = 0; shard < jobs; shard += 1) {
    const child = spawn(
      process.execPath,
      [script, ...options, `--shard=${shard}/${jobs}`],
      { stdio: ['ignore', 'inherit', 'inherit'] }
    );
    child.on('exit', (code) => {
      failed ||= code !== 0;
      pending -= 1;
      if (pending === 0) {
        process.exitCode = failed ? 1 : 0;
      }
    });
  }
}

const optionValue = (options, name) =>
  options.find((option) => option.startsWith(`--${name}=`))?.split('=')[1];

if (
  process.argv[1] === fileURLToPath(import.meta.url) &&
  !optionValue(process.argv.slice(2), 'shard')
) {
  const jobs =
    Number(optionValue(process.argv.slice(2), 'jobs')) ||
    availableParallelism();
  runShards(jobs);
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const options = process.argv.slice(2);
  const [shard, shards] = optionValue(options, 'shard').split('/').map(Number);
  const requireAll = options.includes('--require-all');
  const commonLibrary = options.includes('--common-library');
  const tasks = optionValue(options, 'tasks')?.split(',');
  const binary = optionValue(options, 'translator');
  const chosen = options.filter((option) => !option.startsWith('--'));
  const targets = selectTargets({
    ...(chosen.length ? { targets: chosen } : {}),
    group: optionValue(options, 'target-group'),
    commonLibrary,
  });
  const work = mkdtempSync(join(tmpdir(), 'grammar-native-'));
  let failures = 0;
  let taskIndex = -1;
  try {
    for (const { path, file, task, language } of programFiles()) {
      if (tasks && !tasks.includes(task)) {
        continue;
      }
      taskIndex += 1;
      const fixture = ioFixtures.get(task);
      const original = join(work, `${task}-original`);
      let reference =
        language === 'javascript' ? path : join(folder, `${task}.js`);
      if (runtimeTasks.has(task)) {
        mkdirSync(original, { recursive: true });
        copyLibraries(original, language);
        reference = join(original, basename(path));
        copyFileSync(path, reference);
      }
      const expected = {
        stdout: runners[runtimeTasks.has(task) ? language : 'javascript'].run(
          reference,
          [],
          fixture && prepareExecution(original, fixture)
        ),
        files: fixture ? observeFiles(original, fixture) : [],
      };
      const source = readFileSync(path, 'utf8');
      const meta = translator.toMeta(source, language);
      for (const [targetIndex, target] of targets.entries()) {
        if (shardOf(taskIndex, targetIndex, shards) !== shard) {
          continue;
        }
        const runner = runners[target];
        const label = `${file} -> ${target}`;
        // Declined pairs need no toolchain. The golden tests check the refusal.
        const [declined] = translator.unsupportedConceptsOfMeta(meta, target, {
          commonLibrary,
          from: language,
        });
        if (declined) {
          console.log(`SKIP ${label}: ${declined.concept}: ${declined.reason}`);
          continue;
        }
        // A language with no runtime outside its own environment is skipped
        // everywhere, so it does not count as missing.
        if (runner.unavailable) {
          console.log(`SKIP ${label}: ${runner.unavailable}`);
          continue;
        }
        if (!available(runner.tool)) {
          console.log(`SKIP ${label}: ${runner.tool} is not installed`);
          failures += requireAll ? 1 : 0;
          continue;
        }
        const directory = join(work, `${task}-${language}-${target}`);
        mkdirSync(directory, { recursive: true });
        // Swift allows top-level code only in main.swift when several
        // files are compiled together.
        const output = join(
          directory,
          { java: 'Main.java', swift: 'main.swift', ada: 'main.adb' }[target] ??
            `program${extensions[target]}`
        );
        const library =
          commonLibrary ||
          collectionTasks.has(task) ||
          runtimeTasks.has(task) ||
          fixture
            ? copyLibraries(directory, target)
            : [];
        try {
          const started = Date.now();
          writeFileSync(
            output,
            binary
              ? run(
                  resolve(binary),
                  [
                    'translate',
                    language,
                    target,
                    '-',
                    '--all-or-nothing',
                    ...(commonLibrary ? ['--common-library'] : []),
                  ],
                  { input: source }
                )
              : translator.fromMeta(meta, target, {
                  commonLibrary,
                  from: language,
                })
          );
          // Header and module libraries are found by the compiler itself.
          const sources = [
            'c',
            'cpp',
            'objc',
            'rust',
            'pascal',
            'ada',
          ].includes(target)
            ? []
            : library;
          const actual = runner.run(
            output,
            sources,
            fixture && prepareExecution(directory, fixture)
          );
          compareExecution(
            expected,
            actual,
            fixture ? observeFiles(directory, fixture) : []
          );
          console.log(`PASS ${label}`);
          debugTiming(label, started);
        } catch (error) {
          failures += 1;
          console.log(`FAIL ${label}: ${error.message}`);
        }
      }
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
  process.exitCode = failures ? 1 : 0;
}
