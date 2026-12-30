import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { translate } from '../../js/src/index.js';

const [baselineModule, rust] = process.argv.slice(2);
const baseline = await import(pathToFileURL(baselineModule).href);
const task = JSON.parse(
  readFileSync(
    new URL('../../examples/rosetta/1623.json', import.meta.url),
    'utf8'
  )
);
const source = task.sources.python.slice(0, -1);
assert.equal(task.revision, 413243);
assert.equal(
  createHash('sha256').update(source).digest('hex'),
  '307adcf470b273d77c6db5d1388a9bf990937412f18ed430f067540414716a9c'
);

function observe(program) {
  const runner = fileURLToPath(
    new URL('./original-streams.py', import.meta.url)
  );
  const result = spawnSync('/usr/bin/python3', ['-ISu', runner], {
    input: program,
    encoding: 'utf8',
    timeout: 3000,
    maxBuffer: 4096,
    env: {},
  });
  if (result.error) {
    throw result.error;
  }
  const { status, stdout, stderr } = result;
  assert.equal(status, 0, result.signal || stderr);
  return { program, status, stdout, stderr };
}

const expected = { status: 0, ...task.runs[0] };
const observations = {};
for (const [name, program] of Object.entries({
  original: source,
  baseline: baseline.translate(source, 'python', 'python'),
  javascript: translate(source, 'python', 'python'),
  rust: execFileSync(rust, ['translate', 'python', 'python', '-'], {
    input: source,
    encoding: 'utf8',
    timeout: 10000,
  }),
})) {
  observations[name] = observe(program);
  const streams =
    name === 'baseline'
      ? { status: 0, stdout: expected.stderr, stderr: '' }
      : expected;
  assert.deepEqual(observations[name], { program, ...streams });
}
console.log(JSON.stringify(observations, null, 2));
