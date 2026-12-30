import { readFile, writeFile } from 'node:fs/promises';
import { tasks } from '../../examples/rosetta/integer-search/tasks.mjs';
import { controlledFile } from '../../examples/rosetta/priority/controlled.mjs';
import {
  attachSupplement,
  supplementFile,
  literalPages,
  classicPages,
} from '../../examples/rosetta/priority/supplemental.mjs';
import {
  checkedTranslation,
  javascriptEngine,
} from '../../scripts/check-rosetta.mjs';
const lines = (await readFile(controlledFile, 'utf8')).trimEnd().split('\n');
const pages = [
  ...lines.map((line) => JSON.parse(line).pageid),
  ...tasks.map((task) => task.pageid),
  1172,
  ...literalPages,
  ...classicPages,
];
const fixtures = new Map();
for (const pageid of pages) {
  const file = new URL(
    `../../examples/rosetta/${pageid}.json`,
    import.meta.url
  );
  const {
    revision,
    sources: { python },
  } = JSON.parse(await readFile(file, 'utf8'));
  fixtures.set(pageid, { revision, sources: { python } });
}
const write = process.argv.includes('--write');
const hashes = attachSupplement(
  fixtures,
  lines,
  tasks,
  write ? undefined : await readFile(supplementFile, 'utf8')
);
if (write) {
  await writeFile(supplementFile, hashes);
}
if (process.argv.includes('--read')) {
  const engine = javascriptEngine();
  let passed = 0;
  for (const [pageid, { sources }] of fixtures) {
    for (const [id, source] of Object.entries(sources)) {
      if (id === 'python') {
        continue;
      }
      try {
        checkedTranslation(engine, source, id, 'javascript');
        passed++;
      } catch (e) {
        console.error(pageid, id, e.message);
        process.exitCode = 1;
      }
    }
  }
  console.log({ passed });
}
