import { readFileSync } from 'node:fs';
import task from '../../examples/rosetta/1022.json' with { type: 'json' };
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
  verifyPair,
  verifySource,
} from '../../scripts/check-rosetta.mjs';

const [rust, selection, candidates] = process.argv.slice(2);
if (!rust || !selection) {
  throw new Error('Provide the Rust executable and comma-separated target IDs');
}
const sources = candidates ? JSON.parse(readFileSync(candidates, 'utf8')) : {};
const probe = { ...task, sources };
const engines = [javascriptEngine(), rustEngine(rust)];
const stage = candidates ? 'independent source' : 'generated target';
for (const target of selection.split(',')) {
  try {
    if (candidates) {
      if (!sources[target]) {
        throw new Error(`Missing candidate for ${target}`);
      }
      assertBehavior(observeProgram, sources[target], target, task.runs);
    }
  } catch (error) {
    console.error(`FAIL native Fibonacci sequence / ${target}`);
    console.error(error.message);
    process.exitCode = 1;
    continue;
  }
  for (const engine of engines) {
    try {
      if (candidates) {
        verifySource(probe, target, engine);
      } else {
        verifyPair(probe, target, engine);
      }
      console.log(`PASS ${engine.name} ${stage} / ${target}`);
    } catch (error) {
      const details = [error.message, error.stderr?.trim()].filter(Boolean);
      console.error(`FAIL ${engine.name} ${stage} / ${target}`);
      console.error(details.join('\n'));
      process.exitCode = 1;
    }
  }
}
