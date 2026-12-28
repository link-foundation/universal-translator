import { realpathSync } from 'node:fs';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { withRandomProgress } from './random-progress.mjs';

const driver = fileURLToPath(
  new URL('./drivers/ReplayJavaSourceRandom.java', import.meta.url)
);
const argumentDriver = fileURLToPath(
  new URL('./drivers/LegacyJavaArguments.java', import.meta.url)
);

// Kaffe reads argv as modified UTF-8. A four-byte UTF-8 code point becomes
// a null argument. Transport the UTF-16 units in ASCII for affected launches.
function launchLegacy(directory, target, execution, execute) {
  const launch = (sample) => {
    const command = ['-classpath', directory];
    const args = [...target.slice(1), ...sample.args];
    if (args.some((value) => /[\u{10000}-\u{10ffff}]/u.test(value))) {
      command.push('LegacyJavaArguments', target[0]);
      for (const value of args) {
        command.push(Buffer.from(value, 'utf16le').swap16().toString('hex'));
      }
    } else {
      command.push(target[0], ...args);
    }
    return execute('java-1.4', command, {
      ...sample,
      args: [],
      onCompiled: undefined,
    });
  };
  execution.onCompiled?.(launch);
  return launch(execution);
}

function replay(directory, className, fixture, launch) {
  const progress = join(directory, 'random-progress');
  return withRandomProgress(progress, fixture, () =>
    launch([
      'ReplayJavaSourceRandom',
      String(fixture.bound),
      fixture.values.join(','),
      progress,
      className,
    ])
  );
}

export function runJava(tool, file, library, execution, { run, execute }) {
  const fixture = execution?.randomDraws;
  if (tool === 'java' && !library.length && !fixture) {
    return execute(tool, [file], execution);
  }
  const directory = dirname(file);
  const legacyArgs =
    tool === 'java-1.4' && (execution?.onCompiled || execution?.args.length);
  run(tool === 'java' ? 'javac' : 'javac-1.4', [
    '-d',
    directory,
    file,
    ...library,
    ...(fixture ? [driver] : []),
    ...(legacyArgs ? [argumentDriver] : []),
  ]);
  const classPathFlag = tool === 'java' ? '-cp' : '-classpath';
  const launch = (target) =>
    legacyArgs
      ? launchLegacy(directory, target, execution, execute)
      : execute(tool, [classPathFlag, directory, ...target], execution);
  return fixture
    ? replay(directory, 'Main', fixture, launch)
    : launch(['Main']);
}

export function runKotlin(file, library, execution, { run, execute }) {
  const jar = `${file}.jar`;
  run('kotlinc', [file, ...library, '-include-runtime', '-d', jar], {
    stdio: 'pipe',
  });
  const fixture = execution?.randomDraws;
  if (!fixture) {
    return execute('java', ['-jar', jar], execution);
  }
  const directory = dirname(file);
  run('javac', ['-d', directory, driver]);
  return replay(directory, 'MainKt', fixture, (target) =>
    execute(
      'java',
      ['-cp', [directory, jar].join(delimiter), ...target],
      execution
    )
  );
}

export function runGroovy(file, execution, { run, execute }) {
  const directory = dirname(file);
  const fixture = execution?.randomDraws;
  if (!fixture) {
    return execute('groovy', ['-cp', directory, file], execution);
  }
  run('javac', ['--release', '11', '-d', directory, driver]);
  return replay(directory, file, fixture, ([, ...args]) =>
    execute(
      'groovy',
      [
        '-cp',
        directory,
        '-e',
        'def program = this.class.classLoader.parseClass(new File(args[3])); ReplayJavaSourceRandom.run(program, args)',
        '--',
        ...args,
      ],
      execution
    )
  );
}

function scalaClassPath(directory, run) {
  // The Scala 3.3.4 launcher reparses arguments in a shell. Run the
  // compiled class directly, including when a later run reuses it.
  const runtime = process.env.SCALA_CLASSPATH;
  if (runtime) {
    return [directory, runtime].join(delimiter);
  }
  const compiler = realpathSync(run('sh', ['-c', 'command -v scalac']).trim());
  return [directory, join(dirname(compiler), '..', 'lib', '*')].join(delimiter);
}

export function runScala(compiler, file, library, execution, { run, execute }) {
  const legacy = compiler === 'scalac-2.9';
  // Plain stdout fixtures also have a Main entry point. Use the installed
  // compiler and JVM so the Scala script launcher cannot start a build server.
  const directory = dirname(file);
  run(compiler, ['-d', directory, file, ...library]);
  const launch = legacy
    ? (target) =>
        execute('scala-2.9', ['-classpath', directory, ...target], execution)
    : (target) =>
        execute(
          'java',
          ['-cp', scalaClassPath(directory, run), ...target],
          execution
        );
  const fixture = execution?.randomDraws;
  if (!fixture) {
    return launch(['Main']);
  }
  run(legacy ? 'javac-1.4' : 'javac', [
    ...(legacy ? [] : ['--release', '11']),
    '-d',
    directory,
    driver,
  ]);
  return replay(directory, 'Main$', fixture, launch);
}
