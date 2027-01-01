// Exercise nested short-circuit grouping with unique leaves. Reordering
// or repeating even one comparison changes the recovered source tree.
import { createTranslator, checkEquivalence } from '../../js/src/index.js';
import { machineTargetIds } from '../../js/src/formal/machine.js';
import task from '../../examples/rosetta/11057.json' with { type: 'json' };
import { assertBehavior } from '../../scripts/check-rosetta.mjs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
const translator = createTranslator();
function* conditions(start, count) {
  if (count === 1) {
    yield `x === ${start}`;
  }
  for (let split = 1; split < count; split++) {
    for (const left of conditions(start, split)) {
      for (const right of conditions(start + split, count - split)) {
        for (const op of ['&&', '||']) {
          yield `(${left} ${op} ${right})`;
        }
      }
    }
  }
}
let failures = 0;
for (const to of machineTargetIds) {
  const result = checkEquivalence(translator, {
    source: task.source,
    from: 'javascript',
    to,
  });
  if (!result.equivalent) {
    failures++;
  }
  console.log(
    to,
    'Word search',
    result.equivalent ? 'read back' : result.differences[0]
  );
  if (process.argv.slice(2).includes(to)) {
    assertBehavior(observeProgram, result.translation, to, task.runs);
    console.log(to, 'executed', task.runs.length);
  }
}
let passed = 0;
for (const condition of conditions(1, 5)) {
  const source = `const x = 1; if (${condition}) { console.log(x); }`;
  const result = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'wat',
  });
  if (!result.equivalent) {
    if (failures < 12) {
      console.log(condition, result.differences[0]);
    }
    failures++;
  } else {
    passed++;
  }
}
console.log('five operands passed', passed, 'total failures', failures);
if (failures) {
  process.exitCode = 1;
}
