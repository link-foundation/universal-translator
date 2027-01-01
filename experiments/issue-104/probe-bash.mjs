// The Bash failures from the Rosetta translation shards. Exercise both
// directions and compare selected native runs with independent fixtures.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import {
  checkedTranslation,
  javascriptEngine,
} from '../../scripts/check-rosetta.mjs';

const pages = [
  796, 800, 2257, 2262, 3849, 5466, 5873, 6760, 6783, 7300, 8193, 8946, 10095,
  10646, 10743, 11801, 12274, 12288, 12451, 13030, 13592, 18204, 18212, 18335,
  18723, 18733, 18874,
];
const native = new Set([6760, 2257, 2262, 13030, 18874, 12274]);
const engine = javascriptEngine();

function shell(script, flags) {
  const result = spawnSync('bash', ['--noprofile', '--norc', flags], {
    input: script,
    encoding: 'utf8',
    timeout: 60000,
    env: { PATH: '/usr/bin:/bin' },
  });
  if (result.error) {
    throw result.error;
  }
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  return result.stdout;
}

for (const page of pages) {
  const file = new URL(`../../examples/rosetta/${page}.json`, import.meta.url);
  const { source, runs } = JSON.parse(readFileSync(file, 'utf8'));
  const script = checkedTranslation(engine, source, 'javascript', 'bash');
  checkedTranslation(engine, script, 'bash', 'javascript');
  shell(script, '-n');
  console.log(page, 'JavaScript to Bash and back, Bash syntax passed');
  if (native.has(page)) {
    assert.equal(runs.length, 1);
    assert.deepEqual(Object.keys(runs[0]), ['stdout']);
    assert.equal(shell(script, '-eu'), runs[0].stdout);
    console.log(page, 'native Bash output matched');
  }
}
