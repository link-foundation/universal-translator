// Count identical JavaScript readbacks on a bounded sample without launching
// the fixture programs. The test suites still compare each run with its oracle.
import { readFileSync } from 'node:fs';
import { tasks } from '../../examples/rosetta/integer-search/tasks.mjs';
import { fixtureGroups } from '../../examples/rosetta/priority/fixtures.mjs';
import {
  javascriptEngine,
  checkedTranslation,
} from '../../scripts/check-rosetta.mjs';

const engine = javascriptEngine();
const sample = [
  [
    'integer',
    tasks,
    ['javascript', 'python', 'go', 'rust', 'jvm', 'llvm', 'rocq', 'sql'],
  ],
  [
    'priority',
    fixtureGroups.flatMap(([pages]) => pages),
    ['python', 'javascript', 'rust', 'go'],
  ],
];
for (const [label, pages, sources] of sample) {
  let total = 0;
  let distinct = 0;
  for (let i = 0; i < 16; i++) {
    const { pageid } = pages[Math.floor((i * pages.length) / 16)];
    const file = new URL(
      `../../examples/rosetta/${pageid}.json`,
      import.meta.url
    );
    const test = JSON.parse(readFileSync(file, 'utf8'));
    const programs = new Set();
    for (const id of sources) {
      const source = id === 'javascript' ? test.source : test.sources[id];
      const code = checkedTranslation(engine, source, id, 'javascript');
      for (const run of test.runs) {
        total++;
        programs.add(JSON.stringify([code, run]));
      }
    }
    distinct += programs.size;
  }
  console.log(
    `${label}: ${total} observations, ${distinct} distinct within their own page`
  );
}
