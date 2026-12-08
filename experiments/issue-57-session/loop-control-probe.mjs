import assert from 'node:assert/strict';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
} from '../../scripts/check-rosetta.mjs';

const program = `let accumulation = 0;
for (let outer = 1; outer <= 4; outer++) {
  for (let inner = 1; inner <= 4; inner++) {
    if (inner === 2) {
      continue;
    }
    if (inner === 4) {
      break;
    }
    accumulation += outer * inner;
  }
}
console.log(accumulation);
`;
const runs = [{ stdout: '40\n', stderr: '', exitCode: 0 }];
const skippingUpdate = `let term = 0;
let retried = 0;
while (term < 5) {
  if (term === 1 && retried === 0) {
    retried = 1;
    continue;
  }
  console.log(term + retried);
  term = term + 1;
}
`;
const retryRuns = [{ stdout: '0\n2\n3\n4\n5\n', stderr: '', exitCode: 0 }];
assertBehavior(observeProgram, program, 'javascript', runs);
assertBehavior(observeProgram, skippingUpdate, 'javascript', retryRuns);
const engines = [
  javascriptEngine(),
  ...(process.argv[2] ? [rustEngine(process.argv[2])] : []),
];
for (const engine of engines) {
  const python = engine.translate(program, 'javascript', 'python');
  engine.assertMeaning(program, python, 'javascript', 'python');
  assert.match(python, /\bcontinue\b/u);
  assert.match(python, /\bbreak\b/u);
  assertBehavior(observeProgram, python, 'python', runs);
  const ruby = engine.translate(program, 'javascript', 'ruby');
  engine.assertMeaning(program, ruby, 'javascript', 'ruby');
  assert.match(ruby, /\bnext\b/u);
  assertBehavior(observeProgram, ruby, 'ruby', runs);
  const retry = engine.translate(skippingUpdate, 'javascript', 'python');
  engine.assertMeaning(skippingUpdate, retry, 'javascript', 'python');
  assert.match(retry, /\bwhile\b/u);
  assertBehavior(observeProgram, retry, 'python', retryRuns);
  for (const action of ['break', 'continue']) {
    assert.throws(
      () =>
        engine.translate(`if (true) { ${action}; }\n`, 'javascript', 'python'),
      /requires an enclosing loop/u
    );
    assert.throws(
      () =>
        engine.translate(
          `while (true) { function unrelated() { ${action}; } }\n`,
          'javascript',
          'python'
        ),
      /requires an enclosing loop/u
    );
  }
  assert.throws(
    () =>
      engine.translate(
        'while (true) { continue outer; }\n',
        'javascript',
        'python'
      ),
    /Unexpected "outer" after statement/u
  );
  assert.throws(
    () =>
      engine.translate(
        'for (let n = 0; n < 6; n += 2) { continue; }\n',
        'javascript',
        'python'
      ),
    /requires a loop update/u
  );
  console.log(
    `PASS ${engine.name} nested transfers in JavaScript, Python and Ruby`
  );
}
