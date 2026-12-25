import controlledProfiles from '../../examples/rosetta/priority/controlled-profiles.json' with { type: 'json' };
import { createInterface } from 'node:readline';
import { readFile } from 'node:fs/promises';
import { sentences } from '../../examples/rosetta/priority/controlled.mjs';
import {
  javascriptEngine,
  verifySource,
  verifyPair,
} from '../../scripts/check-rosetta.mjs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';

const engine = javascriptEngine();
const [selection = 'english', mode = 'source'] = process.argv.slice(2);
const profiles =
  selection === 'all' ? controlledProfiles : selection.split(',');
let passed = 0;
let failed = 0;
for await (const line of createInterface({ input: process.stdin })) {
  const { pageid, rows, unsupported } = JSON.parse(line);
  if (!rows) {
    throw new Error(`Page ${pageid}: ${unsupported ?? 'missing rows'}`);
  }
  const test = JSON.parse(
    await readFile(
      new URL(`../../examples/rosetta/${pageid}.json`, import.meta.url)
    )
  );
  const cache = new Map();
  function observe(source, target, run) {
    const key = JSON.stringify([source, target, run]);
    if (!cache.has(key)) {
      cache.set(key, observeProgram(source, target, run));
    }
    return cache.get(key);
  }
  for (const id of profiles) {
    try {
      test.sources[id] = sentences(rows, id);
      if (mode === 'show') {
        console.log(test.sources[id]);
        continue;
      }
      if (mode !== 'pair') {
        verifySource(test, id, engine, observe);
      }
      if (mode !== 'source') {
        verifyPair(test, id, engine, observe);
      }
      passed++;
    } catch (error) {
      console.log(pageid, id, JSON.stringify(error.message).slice(0, 330));
      failed++;
      process.exitCode = 1;
    }
  }
  if (selection === 'all' || (passed + failed) % 50 === 0) {
    console.error({ pageid, passed, failed });
  }
}
console.log({ passed, failed });
