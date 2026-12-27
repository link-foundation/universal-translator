import { realpathSync } from 'node:fs';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { withRandomProgress } from './random-progress.mjs';

const driver = fileURLToPath(
  new URL('./drivers/ReplayJavaSourceRandom.java', import.meta.url)
);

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
  run(tool === 'java' ? 'javac' : 'javac-1.4', [
    '-d',
    directory,
    file,
    ...library,
    ...(fixture ? [driver] : []),
  ]);
  const classPathFlag = tool === 'java' ? '-cp' : '-classpath';
  const launch = (target) =>
    execute(tool, [classPathFlag, directory, ...target], execution);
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
