#!/usr/bin/env node
import controlledProfiles from '../../examples/rosetta/priority/controlled-profiles.mjs';
import { readFile } from 'node:fs/promises';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  javascriptEngine,
  rustEngine,
  verifyContract,
} from '../../scripts/check-rosetta.mjs';
import { readCatalog } from '../../scripts/rosetta-catalog.mjs';

const [binary, ...pages] = process.argv.slice(2);
const engines = [javascriptEngine()];
if (binary && binary !== '-') {
  engines.push(rustEngine(binary));
}
const profiles = controlledProfiles;
const catalog = await readCatalog();
for (const page of pages.length
  ? pages.map(Number)
  : [1173, 1175, 5330, 8088, 8845, 2710, 1541, 469, 22873]) {
  const task = catalog.find(({ pageid }) => pageid === page);
  const test = JSON.parse(
    await readFile(
      new URL(`../../examples/rosetta/${page}.json`, import.meta.url)
    )
  );
  if (task.revision !== test.revision) {
    throw new Error(`Unpinned task ${page}`);
  }
  // Identical emitted JS occurs across profiles. Run each distinct program and
  // input once per task. Always parse and compare every individual translation.
  const executions = new Map();
  function observe(source, target, run) {
    if (target !== 'javascript') {
      throw new Error('Expected executable JavaScript');
    }
    const key = JSON.stringify([source, run]);
    if (!executions.has(key)) {
      executions.set(key, observeProgram(source, target, run));
    }
    return executions.get(key);
  }
  let failures = 0;
  verifyContract(
    test,
    task,
    engines,
    (message) => {
      failures++;
      console.error(message);
      process.exitCode = 1;
    },
    profiles,
    {
      observe: process.env.UT_TRANSLATION_ONLY === '1' ? null : observe,
      formats: [],
    }
  );
  console.log(
    page,
    task.title,
    profiles.length,
    'profiles',
    executions.size,
    'executions',
    failures,
    'errors'
  );
}
