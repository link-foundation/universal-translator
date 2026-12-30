// Check translated fixtures against the pinned compilers. Use --run only
// with reviewed, self-contained, deterministic examples. Blood requires --run.
// bun --smol experiments/issue-89/check-scalar-cases.mjs /tmp/report kova 14318 889
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createTranslator } from '../../js/src/index.js';
import { meaningDifference } from '../../js/src/meta/tree.js';

const [folder, id, ...pages] = process.argv.slice(2);
if (!folder || !['blood', 'kova'].includes(id) || !pages.length) {
  throw new Error(
    'Expected folder, compiler (blood or kova), and numeric page IDs'
  );
}
const run = pages[0] === '--run';
if (run) {
  pages.shift();
}
if (!pages.length || (id === 'blood' && !run)) {
  throw new Error(
    'Use --run and one or more reviewed pages for standalone Blood files'
  );
}
const translator = createTranslator();
mkdirSync(folder, { recursive: true });
for (const page of pages) {
  if (!/^\d+$/u.test(page)) {
    throw new Error('Expected numeric page ID');
  }
  const fixture = JSON.parse(
    readFileSync(
      new URL(`../../examples/rosetta/${page}.json`, import.meta.url),
      'utf8'
    )
  );
  const file = resolve(folder, `p${page}.${id}`);
  try {
    const meta = translator.toMeta(fixture.source, 'javascript');
    const code = translator.fromMeta(meta, id, { from: 'javascript' });
    writeFileSync(file, code);
    const difference = meaningDifference(meta, translator.toMeta(code, id));
    if (difference !== undefined) {
      throw new Error(`readback ${JSON.stringify(difference)}`);
    }
    if (
      run &&
      (fixture.runs.length !== 1 ||
        Object.keys(fixture.runs[0]).join() !== 'stdout')
    ) {
      throw new Error('Expected a single run with stdout only');
    }
    const check = spawnSync(id, run ? ['run', file, '--'] : ['check', file], {
      cwd: resolve(folder),
      encoding: 'utf8',
    });
    if (check.error) {
      throw check.error;
    }
    writeFileSync(`${file}.log`, check.stdout + check.stderr);
    if (run && check.status === 0 && check.stdout !== fixture.runs[0].stdout) {
      throw new Error('Native output differs from the fixture');
    }
    if (check.status !== 0) {
      process.exitCode = 1;
      console.log(
        page,
        id,
        (check.stdout + check.stderr)
          .split('\n')
          .find(
            (line) => line.includes('error') || line.includes('rejected')
          ) ?? check.status
      );
    }
  } catch (error) {
    process.exitCode = 1;
    console.log(page, id, error.message.slice(0, 160));
  }
}
