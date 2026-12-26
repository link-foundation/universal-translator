import { readFile } from 'node:fs/promises';
import { tasks } from '../../examples/rosetta/integer-search/tasks.mjs';
import { integerInputs } from '../../examples/rosetta/priority/supplemental.mjs';
import {
  javascriptEngine,
  verifySource,
  caseProblems,
} from '../../scripts/check-rosetta.mjs';
import assert from 'node:assert/strict';

const engine = javascriptEngine();
let passed = 0;
for (const { pageid } of [...tasks, { pageid: 1172 }]) {
  const fixture = JSON.parse(
    await readFile(
      new URL(`../../examples/rosetta/${pageid}.json`, import.meta.url),
      'utf8'
    )
  );
  Object.assign(fixture.sources, integerInputs(fixture.sources.python));
  try {
    assert.deepEqual(
      caseProblems(fixture, { pageid, revision: fixture.revision }),
      []
    );
    verifySource(fixture, 'agda', engine);
    passed++;
  } catch (error) {
    console.error(pageid, error.message.slice(0, 220));
    process.exitCode = 1;
  }
  if (passed % 50 === 0) {
    console.log(passed);
  }
}
console.log({ passed });
