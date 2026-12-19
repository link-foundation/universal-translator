// Only reviewed local cases and fixtures. Perl can run BEGIN at compile
// time, so never use this probe with downloaded source.
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
const cases = read('data/grammars/perl/scanner-samples.json');
for (const feature of readdirSync('examples/rosetta').sort()) {
  if (!/^\d+\.json$/u.test(feature)) {
    continue;
  }
  const source = read(`examples/rosetta/${feature}`).sources?.perl;
  if (source !== undefined) {
    cases.push({ feature, source, ok: true });
  }
}
for (const { feature, source, ok: expected } of cases) {
  const result = spawnSync('perl', ['-c'], {
    input: source,
    encoding: 'utf8',
    env: { PATH: process.env.PATH, LC_ALL: 'C' },
  });
  if (result.error) {
    throw result.error;
  }
  const ok = result.status === 0;
  console.log(
    JSON.stringify({ feature, expected, ok, error: result.stderr.trim() })
  );
  if (ok !== expected) {
    process.exitCode = 1;
  }
}
