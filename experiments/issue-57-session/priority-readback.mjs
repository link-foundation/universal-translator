// Identify the first reader or writer that blocks each wider profile.
// Never execute generated text or turn these candidates into source fixtures.
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import {
  javascriptEngine,
  priorityGroups,
  rosettaTargets,
} from '../../scripts/check-rosetta.mjs';
import { readCatalog } from '../../scripts/rosetta-catalog.mjs';
import { priorityLanguages } from '../../scripts/rosetta-coverage.mjs';

export function probeReadback(engine, source, target) {
  let stage = 'emit';
  try {
    const out = engine.translate(source, 'javascript', target);
    stage = 'read';
    engine.assertMeaning(source, out, 'javascript', target);
    stage = 'return';
    const back = engine.translate(out, target, 'javascript');
    stage = 'compare';
    engine.assertMeaning(out, back, target, 'javascript');
    return { stage: 'equivalent' };
  } catch (error) {
    return { stage, error: error.message.split('\n')[0].slice(0, 240) };
  }
}

async function selections(args) {
  const targets = [];
  const pages = new Set();
  for (const arg of args) {
    if (arg.startsWith('--pages=')) {
      for (const page of arg.slice('--pages='.length).split(',')) {
        if (!/^[1-9][0-9]*$/u.test(page)) {
          throw new Error(`Expected numeric page ID, got ${page}`);
        }
        pages.add(Number(page));
      }
    } else if (arg === '--natural') {
      const { naturalLanguageIds } = await import('../../js/src/index.js');
      targets.push(...naturalLanguageIds());
    } else {
      targets.push(arg);
    }
  }
  const available = rosettaTargets.filter(
    (id) => !priorityLanguages.includes(id)
  );
  if (!targets.length) {
    targets.push(...available);
  }
  for (const id of targets) {
    if (!available.includes(id)) {
      throw new Error(`Expected an additional profile, got ${id}`);
    }
  }
  return { targets, pages };
}

async function probe(args) {
  const { targets, pages } = await selections(args);
  const dir = new URL('../../examples/rosetta/', import.meta.url);
  const files = new Set(await readdir(dir));
  const engine = javascriptEngine();
  const totals = new Map(targets.map((id) => [id, 0]));
  let count = 0;
  for (const task of await readCatalog()) {
    const { pageid, revision } = task;
    const file = `${pageid}.json`;
    if ((pages.size && !pages.has(pageid)) || !files.has(file)) {
      continue;
    }
    const fixture = JSON.parse(await readFile(new URL(file, dir), 'utf8'));
    if (fixture.scope !== 'priority') {
      continue;
    }
    const [, group] = priorityGroups([task], new Map([[pageid, fixture]]));
    if (group.problems.length) {
      throw new Error(JSON.stringify(group.problems));
    }
    count++;
    for (const target of totals.keys()) {
      const result = probeReadback(engine, fixture.source, target);
      if (result.stage === 'equivalent') {
        totals.set(target, totals.get(target) + 1);
      } else {
        process.exitCode = 1;
      }
      console.log(JSON.stringify({ pageid, revision, target, ...result }));
    }
  }
  if (pages.size && count !== pages.size) {
    throw new Error(`Found ${count} of ${pages.size} priority programs`);
  }
  if (!count) {
    throw new Error('No four-language drafts to check');
  }
  console.error(
    JSON.stringify({
      engine: engine.name,
      count,
      equivalent: Object.fromEntries(totals),
    })
  );
}
if (fileURLToPath(import.meta.url) === process.argv[1]) {
  await probe(process.argv.slice(2));
}
