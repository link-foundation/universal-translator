// bun --smol experiments/issue-89/ada-native.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  createReadStream,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { adaSource } from '../../examples/rosetta/priority/recipe-ada.mjs';

const base = new URL('../../examples/rosetta/', import.meta.url);
function check(pageid, rows, translation) {
  const page = JSON.parse(
    readFileSync(new URL(`${pageid}.json`, base), 'utf8')
  );
  const cwd = mkdtempSync(join(tmpdir(), 'ada-reference-'));
  try {
    const source = translation ?? (rows ? adaSource(rows) : page.sources.ada);
    writeFileSync(join(cwd, 'main.adb'), source);
    execFileSync(
      'gnatmake',
      [
        '-q',
        '-gnat2022',
        '-gnatwa',
        '-gnatwe',
        `-I${resolve('common-library')}`,
        'main.adb',
      ],
      { cwd }
    );
    const output = execFileSync('./main', [], { cwd, encoding: 'utf8' });
    assert.equal(output, page.runs[0].stdout, String(pageid));
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

check(21137);
check(8020);
check(9457);
check(12786);
const pending = new Set([
  1018, 1090, 2330, 2337, 6763, 7530, 8727, 10078, 10805, 11965, 13299, 13556,
  13569, 13804, 14103,
]);
const input = createReadStream(new URL('priority/controlled.jsonl', base));
for await (const line of createInterface({ input })) {
  const { pageid, rows } = JSON.parse(line);
  if (pending.delete(pageid)) {
    check(pageid, rows);
  }
}
assert.equal(pending.size, 0);

// Run the production writer after the independent references.
const { checkEquivalence, createTranslator } =
  await import('../../js/src/index.js');
const translator = createTranslator();
for (const pageid of [1200, 2330, 2337, 10023, 21137]) {
  const page = JSON.parse(
    readFileSync(new URL(`${pageid}.json`, base), 'utf8')
  );
  const result = checkEquivalence(translator, {
    source: page.source,
    from: 'javascript',
    to: 'ada',
    options: { mode: 'literal' },
  });
  assert.ok(result.equivalent, JSON.stringify(result.differences));
  check(pageid, undefined, result.translation);
}
