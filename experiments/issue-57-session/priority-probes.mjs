// Run reviewed four-language references and their direct native translations.
// Use only the committed fixtures, never downloaded wiki programs.
import { readFile } from 'node:fs/promises';
import {
  javascriptEngine,
  rustEngine,
  verifyContract,
  priorityGroups,
} from '../../scripts/check-rosetta.mjs';
import { readCatalog } from '../../scripts/rosetta-catalog.mjs';
import { priorityLanguages } from '../../scripts/rosetta-coverage.mjs';

const [binary, ...pages] = process.argv.slice(2);
const catalog = await readCatalog();
if (!pages.length) {
  throw new Error('Provide a Rust translator path or - followed by page IDs');
}
const engines = [javascriptEngine()];
if (binary !== '-') {
  engines.push(rustEngine(binary));
}
for (const page of pages) {
  const task = catalog.find(({ pageid }) => pageid === Number(page));
  if (!task) {
    throw new Error(`Unknown page ${page}`);
  }
  const fixture = JSON.parse(
    await readFile(
      new URL(`../../examples/rosetta/${task.pageid}.json`, import.meta.url),
      'utf8'
    )
  );
  const [, group] = priorityGroups([task], new Map([[task.pageid, fixture]]));
  if (!group.tasks.length || group.problems.length) {
    throw new Error(
      `Expected a pinned four-language draft for ${page}: ${JSON.stringify(group.problems)}`
    );
  }
  let passed = 0;
  let failed = 0;
  verifyContract(
    fixture,
    task,
    engines,
    (error) => {
      console.error(error);
      process.exitCode = 1;
    },
    priorityLanguages,
    {
      direct: true,
      formats: group.formats,
      record: (_target, _label, ok) => {
        if (ok) {
          passed++;
        } else {
          failed++;
        }
      },
    }
  );
  console.log(`${page} ${task.title} ${passed} passed, ${failed} failed`);
}
