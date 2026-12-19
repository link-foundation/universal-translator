import { nativeProbeTargets } from './native-probe-targets.mjs';
import { naturalLanguageIds } from '../../js/src/natural/catalog.js';
import { readFileSync } from 'node:fs';
import pinned from '../../examples/rosetta/469.json' with { type: 'json' };
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
  verifyPair,
  verifySource,
} from '../../scripts/check-rosetta.mjs';

// The controlled-tasks group exercises these profiles via JavaScript.
const controlled = new Set(naturalLanguageIds());
const [rust, selection, candidates] = process.argv.slice(2);
const task = candidates
  ? { ...pinned, ...JSON.parse(readFileSync(candidates, 'utf8')) }
  : pinned;
const targets = selection?.split(',') ?? nativeProbeTargets(task);
assertBehavior(observeProgram, task.source, 'javascript', task.runs);
for (const target of targets) {
  const source = task.sources[target];
  if (source && !controlled.has(target)) {
    assertBehavior(observeProgram, source, target, task.runs);
  }
}
for (const engine of [
  javascriptEngine(),
  ...(rust ? [rustEngine(rust)] : []),
]) {
  for (const target of targets) {
    try {
      verifyPair(task, target, engine);
      if (task.sources[target]) {
        verifySource(task, target, engine);
      }
      console.log(`PASS ${engine.name} integer comparison → ${target}`);
    } catch (error) {
      console.error(`${engine.name} → ${target}: ${error.message}`);
      process.exitCode = 1;
    }
  }
}
