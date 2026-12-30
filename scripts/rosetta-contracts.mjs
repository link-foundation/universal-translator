import { readFileSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import {
  attachJvm,
  jvmFile,
} from '../examples/rosetta/priority/jvm-inputs.mjs';
import { helloLesson } from '../examples/rosetta/lesson.mjs';
import {
  attachWasm,
  wasmFile,
} from '../examples/rosetta/priority/wasm-inputs.mjs';
import {
  attachTyped,
  fortranFile,
  typedFile,
} from '../examples/rosetta/priority/typed-inputs.mjs';
import {
  attachSupplement,
  supplementFile,
} from '../examples/rosetta/priority/supplemental.mjs';
import {
  attachControlled,
  controlledFile,
} from '../examples/rosetta/priority/controlled.mjs';
import {
  attachEditions,
  editionFile,
} from '../examples/rosetta/priority/python-editions.mjs';

const directory = new URL('../examples/rosetta/', import.meta.url);

async function readContracts(
  tasks,
  select = () => true,
  project = (test) => test
) {
  const tests = new Map();
  const ids = new Set(tasks.map(({ pageid }) => pageid));
  for (const file of await readdir(directory)) {
    if (!file.endsWith('.json')) {
      continue;
    }
    const pageid = Number(file.slice(0, -5));
    if (!ids.has(pageid) || file !== `${pageid}.json`) {
      throw new Error(
        `Contract ${file} has no corresponding task in the pinned catalog`
      );
    }
    if (select(pageid)) {
      const test = JSON.parse(await readFile(new URL(file, directory), 'utf8'));
      tests.set(pageid, pageid === 8030 ? test : project(test, pageid));
    }
  }
  return tests;
}

// Every direct input lives in the base JSON. The inventory separately checks
// generated editions and digests. Keep just the requested shard's original
// sources here, including the linked greeting when the lesson is selected.
export async function directionContracts(tasks, selected, sources) {
  const ids = new Set(selected.map(({ pageid }) => pageid));
  const tests = await readContracts(
    tasks,
    (id) => ids.has(id) || (id === 19 && ids.has(8030)),
    (test) => ({
      revision: test.revision,
      source: sources.includes('javascript') ? test.source : undefined,
      sources: Object.fromEntries(
        sources
          .filter((id) => id !== 'javascript')
          .map((id) => [id, test.sources?.[id]])
      ),
    })
  );
  if (tests.has(8030)) {
    tests.set(8030, helloLesson(tests.get(8030), tests.get(19)));
    if (!ids.has(19)) {
      tests.delete(19);
    }
  }
  return tests;
}

// The inventory visits every profile of a page together. Retain the Python
// input for manifest checks, but avoid keeping every direct source resident
// while expanding the priority recipes. Keep the keys for collision checks.
export function inventoryProjection(
  readSources = (id) =>
    JSON.parse(readFileSync(new URL(`${id}.json`, directory), 'utf8')).sources
) {
  let current;
  let inputs;
  return (test, pageid) => {
    const sources = test?.sources;
    if (
      test?.scope === 'priority' ||
      !sources ||
      typeof sources !== 'object' ||
      Array.isArray(sources)
    ) {
      return test;
    }
    for (const id of Object.keys(sources)) {
      if (id === 'python') {
        continue;
      }
      Object.defineProperty(sources, id, {
        enumerable: true,
        get() {
          if (pageid !== current) {
            inputs = readSources(pageid);
            current = pageid;
          }
          return inputs[id];
        },
      });
    }
    return test;
  };
}

// The mandatory inventory jobs validate every manifest. A translation shard
// only needs to expand recipes for its own pages, including linked lessons.
async function manifest(file, ids) {
  const lines = (await readFile(file, 'utf8')).trimEnd().split('\n');
  return ids ? lines.filter((line) => ids.has(JSON.parse(line).pageid)) : lines;
}

export async function loadContracts(
  tasks,
  { inventory = false, selected } = {}
) {
  const ids = selected && new Set(selected.map(({ pageid }) => pageid));
  const linked = ids?.has(8030) && !ids.has(19);
  if (linked) {
    ids.add(19);
  }
  const tests = await readContracts(
    tasks,
    ids && ((id) => ids.has(id)),
    inventory ? inventoryProjection() : undefined
  );
  const recipes = await manifest(controlledFile, ids);
  attachControlled(tests, recipes);
  attachEditions(tests, await manifest(editionFile, ids));
  await attachInputs(tests, recipes, ids);
  if (tests.has(8030)) {
    tests.set(8030, helloLesson(tests.get(8030), tests.get(19)));
    if (linked) {
      tests.delete(19);
    }
  }
  return tests;
}

async function attachInputs(tests, recipes, ids) {
  const { tasks: integers } =
    await import('../examples/rosetta/integer-search/tasks.mjs');
  let expected = await readFile(supplementFile, 'utf8');
  if (ids) {
    expected = expected
      .split('\n')
      .filter((line) => ids.has(Number(line.split('  ')[1])))
      .map((line) => `${line}\n`)
      .join('');
  }
  attachSupplement(tests, recipes, integers, expected, ids);
  const typed = await manifest(typedFile, ids);
  const fortran = await manifest(fortranFile, ids);
  if (typed.length || fortran.length) {
    attachTyped(tests, recipes, typed.join('\n'), fortran.join('\n'));
  }
  for (const [file, attach] of [
    [jvmFile, attachJvm],
    [wasmFile, attachWasm],
  ]) {
    const entries = await manifest(file, ids);
    if (entries.length) {
      attach(tests, recipes, entries.join('\n'));
    }
  }
}
