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
assertBehavior(observeProgram, program, 'javascript', runs);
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
