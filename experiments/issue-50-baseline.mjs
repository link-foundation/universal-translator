// Run the new regression against the original catalog and embedded data,
// restoring the working draft even if the command fails.
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const revision = process.argv[2] ?? 'ef87ce680b08734b158b756f59ccaffa1a6a5583';
const paths = ['js/src/natural/catalog.js', 'js/src/natural/sources.js'];
const originals = paths.map((path) => readFileSync(path));
try {
  for (const path of paths) {
    writeFileSync(path, execFileSync('git', ['show', `${revision}:${path}`]));
  }
  const result = spawnSync(
    process.execPath,
    ['--test', '--test-timeout=30000', 'js/tests/natural-definitions.test.js'],
    { encoding: 'utf8', maxBuffer: 1024 * 1024 }
  );
  writeFileSync(
    'docs/case-studies/issue-50/data/regression-before.log',
    result.stdout + result.stderr
  );
  if (result.status !== 1) {
    throw new Error(
      `Expected baseline regression failure, received ${result.status}`
    );
  }
  console.log(
    `Baseline ${revision} fails the recursive-definition regression; draft restored.`
  );
} finally {
  paths.forEach((path, index) => writeFileSync(path, originals[index]));
}
