import { spawn, spawnSync } from 'node:child_process';

// Concurrent HotSpot launches can print hsperfdata lock warnings on stdout.
// Keep the counters private so exact stream comparisons remain meaningful.
const privateCounters = '-XX:+PerfDisableSharedMem';
// HotSpot otherwise sizes GC and compiler pools from the host CPU count,
// even when a worker has a much smaller process/thread allowance.
const jvmOptions = [privateCounters, '-XX:ActiveProcessorCount=2'];

export const run = (command, args, { observeStderr, ...options } = {}) => {
  if (command === 'java') {
    args = [...jvmOptions, ...args];
  } else if (['scala', 'scalac', 'groovy'].includes(command)) {
    // The single-file Scala launcher can fork another JVM. Only use
    // JAVA_TOOL_OPTIONS there, as its startup notice would affect stderr
    // fixtures (which use java directly or Groovy's own option variable).
    const key = command === 'groovy' ? 'JAVA_OPTS' : 'JAVA_TOOL_OPTIONS';
    const env = options.env ?? process.env;
    options.env = {
      ...env,
      [key]: [env[key], ...jvmOptions].filter(Boolean).join(' '),
    };
  }
  const started = Date.now();
  const result = spawnSync(command, args, {
    encoding: 'utf8',
    timeout: 120000,
    ...options,
  });
  if (result.status !== 0 || result.error) {
    const reason = [
      result.error,
      result.signal && `signal ${result.signal}`,
      Number.isInteger(result.status) && `exit status ${result.status}`,
    ]
      .filter(Boolean)
      .join(', ');
    const diagnostics = [result.stderr, result.stdout].join('\n').trimEnd();
    throw new Error(
      `${command} ${args.join(' ')} failed: ${reason} after ${Date.now() - started}ms\n${diagnostics}`
    );
  }
  observeStderr?.(result.stderr);
  return result.stdout;
};

// Run the checks in `jobs` worker processes and stream their output.
export function runShards(jobs, script) {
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
