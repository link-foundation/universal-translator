#!/usr/bin/env node
// Exercise both translation directions and the JS behavior of every reviewed
// textual fixture, even while the strict all-native job is blocked by gaps.
// Never use this script on downloaded or generated wiki programs.
import { readFile, readdir } from 'node:fs/promises';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  javascriptEngine,
  rustEngine,
  rosettaTargets,
  assertBehavior,
  verifySource,
  caseProblems,
} from '../../scripts/check-rosetta.mjs';
import { readCatalog } from '../../scripts/rosetta-catalog.mjs';

const root = new URL('../../examples/rosetta/', import.meta.url);
const [binary, ...pages] = process.argv.slice(2);
const engines = [javascriptEngine()];
if (binary && binary !== '-') {
  engines.push(rustEngine(binary));
}
const fixtures = new Set(await readdir(root));

function checkTask(test, engine) {
  const executions = new Map();
  const failures = {};
  function observe(source, target, run) {
    if (target !== 'javascript') {
      throw new Error('Expected JS');
    }
    const key = JSON.stringify([source, run]);
    if (!executions.has(key)) {
      executions.set(key, observeProgram(source, target, run));
    }
    return executions.get(key);
  }
  function check(phase, id, run) {
    try {
      run();
    } catch (error) {
      (failures[phase] ??= []).push(id);
      if (process.env.ROSETTA_VERBOSE === '1') {
        console.error(
          test.revision,
          engine.name,
          phase,
          id,
          JSON.stringify(error.message.slice(0, 240))
        );
      }
    }
  }
  assertBehavior(observe, test.source, 'javascript', test.runs);
  for (const id of rosettaTargets) {
    check('roundTrip', id, () => {
      const output = engine.translate(test.source, 'javascript', id);
      engine.assertMeaning(test.source, output, 'javascript', id);
      const back = engine.translate(output, id, 'javascript');
      engine.assertMeaning(output, back, id, 'javascript');
      assertBehavior(observe, back, 'javascript', test.runs);
    });
    if (id !== 'javascript' && Object.hasOwn(test.sources, id)) {
      check('independent', id, () => verifySource(test, id, engine, observe));
    }
  }
  for (const [format, inputs] of Object.entries(test.binaries ?? {})) {
    check('binary', format, () => {
      for (const [index, input] of inputs.entries()) {
        const bytes = Buffer.from(input, 'base64');
        const translated = engine.binary(bytes, format);
        engine.assertMeaning(bytes, translated, format);
        assertBehavior(observe, translated, 'javascript', [test.runs[index]]);
      }
    });
  }
  return { engine: engine.name, executions: executions.size, failures };
}
const catalog = await readCatalog();
if (
  pages.some(
    (id) =>
      !fixtures.has(`${id}.json`) ||
      !catalog.some((task) => String(task.pageid) === id)
  )
) {
  throw new Error('Expected pinned page IDs with checked-in fixtures');
}
for (const task of catalog) {
  const file = `${task.pageid}.json`;
  if (
    !fixtures.has(file) ||
    (pages.length && !pages.includes(String(task.pageid)))
  ) {
    continue;
  }
  const test = JSON.parse(await readFile(new URL(file, root)));
  const missing = rosettaTargets.filter(
    (id) => id !== 'javascript' && !Object.hasOwn(test.sources, id)
  );
  const problems = caseProblems(test, task);
  if (task.revision !== test.revision) {
    throw new Error(`Stale task ${task.pageid}`);
  }
  const checks = engines.map((engine) => checkTask(test, engine));
  console.log(
    JSON.stringify({
      ...task,
      targets: rosettaTargets.length,
      missing,
      problems,
      checks,
    })
  );
  if (
    problems.length ||
    checks.some((result) => Object.keys(result.failures).length)
  ) {
    process.exitCode = 1;
  }
}
