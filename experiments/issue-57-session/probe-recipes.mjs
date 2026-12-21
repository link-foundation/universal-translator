// Stream the fixture-only syntax trees from controlled-python.py.
import { createInterface } from 'node:readline';
import { readFile } from 'node:fs/promises';
import {
  javascriptEngine,
  verifySource,
  assertBehavior,
  checkedTranslation,
} from '../../scripts/check-rosetta.mjs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';

function compare(stage, engine, input, id, test) {
  if (stage === 'show') {
    console.log(input);
  } else if (stage === 'native') {
    assertBehavior(observeProgram, input, id, test.runs);
  } else if (stage === 'meaning') {
    checkedTranslation(engine, input, id, 'javascript');
  } else {
    verifySource(test, id, engine);
  }
}

export async function probeRecipes(available, render) {
  const engine = javascriptEngine();
  const [selection = 'all', mode = 'all'] = process.argv.slice(2);
  const profiles = selection === 'all' ? available : selection.split(',');
  if (!['all', 'readback', 'native', 'meaning', 'show'].includes(mode)) {
    throw new Error('Unknown verification mode');
  }
  let passed = 0;
  let failed = 0;
  for await (const line of createInterface({ input: process.stdin })) {
    const { pageid, rows, unsupported } = JSON.parse(line);
    if (!rows) {
      throw new Error(`${pageid}: ${unsupported}`);
    }
    const test = JSON.parse(
      await readFile(
        new URL(`../../examples/rosetta/${pageid}.json`, import.meta.url),
        'utf8'
      )
    );
    for (const id of profiles) {
      for (const stage of mode === 'all' ? ['native', 'readback'] : [mode]) {
        try {
          const input = render(rows, id);
          test.sources[id] = input;
          compare(stage, engine, input, id, test);
          passed++;
        } catch (error) {
          console.log(
            pageid,
            id,
            stage,
            JSON.stringify(error.message).slice(0, 320)
          );
          failed++;
          process.exitCode = 1;
        }
      }
    }
  }
  if (!passed && !failed) {
    throw new Error('No matching programs');
  }
  console.log({ passed, failed });
}
