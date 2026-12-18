// Parse only checked-in samples. An unterminated heredoc produces a
// diagnostic but can exit successfully, so check both outputs.
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
const cases = read('data/grammars/bash/scanner-samples.json');
for (const feature of readdirSync('examples/rosetta').sort()) {
  if (!/^\d+\.json$/u.test(feature)) {
    continue;
  }
  const source = read(`examples/rosetta/${feature}`).sources?.bash;
  if (source !== undefined) {
    cases.push({ feature, source, ok: true });
  }
}
for (const { feature, source, ok: expected } of cases) {
  const result = spawnSync(
    'bash',
    ['--noprofile', '--norc', '-O', 'extglob', '-n'],
    {
      input: source,
      encoding: 'utf8',
      env: { PATH: process.env.PATH, LC_ALL: 'C' },
    }
  );
  if (result.error) {
    throw result.error;
  }
  const ok = result.status === 0 && !result.stderr;
  console.log(
    JSON.stringify({ feature, expected, ok, error: result.stderr.trim() })
  );
  if (ok !== expected) {
    process.exitCode = 1;
  }
}
