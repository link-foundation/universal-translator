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
  } else {
    console.log(term + retried);
  }
  term = term + 1;
}
`;
const retryRuns = [{ stdout: '0\n2\n3\n4\n5\n', stderr: '', exitCode: 0 }];
const stride = `for term in range(1, 11, 2):
    if term == 3:
        continue
    if term == 7:
        break
    print(term)
`;
const strideRuns = [{ stdout: '1\n5\n', stderr: '', exitCode: 0 }];
const dRange = `import std.stdio;

void main() {
    foreach (i; -1 .. 4) {
        if (i == 0) {
            continue;
        }
        writeln(i);
        i = 9;
    }
    foreach (j; 2 .. 1) {
        writeln(j);
    }
}
`;
const dRangeRuns = [{ stdout: '-1\n1\n2\n3\n', stderr: '', exitCode: 0 }];
assertBehavior(observeProgram, program, 'javascript', runs);
assertBehavior(observeProgram, skippingUpdate, 'javascript', retryRuns);
assertBehavior(observeProgram, stride, 'python', strideRuns);
assertBehavior(observeProgram, dRange, 'd', dRangeRuns);
const engines = [
  javascriptEngine(),
  ...(process.argv[2] ? [rustEngine(process.argv[2])] : []),
];
for (const engine of engines) {
  const dRangePython = engine.translate(dRange, 'd', 'python');
  engine.assertMeaning(dRange, dRangePython, 'd', 'python');
  assertBehavior(observeProgram, dRangePython, 'python', dRangeRuns);
  assert.throws(
    () =>
      engine.translate(
        'void main() { int upper = 3; foreach (i; 1 .. upper) {} }',
        'd',
        'python'
      ),
    /literal signed 32-bit bounds/u
  );
  console.log(
    `PASS ${engine.name} bounded D ranges and independent iterator assignments`
  );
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
  const next = `let attempts = 0;
for (var n = 0; n < 6; n += 2) {
  attempts++;
  if (attempts > 3) { break; }
  if (n === 2) { continue; }
  console.log(n);
}
console.log(attempts);`;
  const advanced = engine.translate(next, 'javascript', 'python');
  engine.assertMeaning(next, advanced, 'javascript', 'python');
  assertBehavior(observeProgram, advanced, 'python', [{ stdout: '0\n4\n3\n' }]);
  assert.throws(
    () =>
      engine.translate(
        '<?php\nwhile (true) { while (true) { continue 2; } }\n',
        'php',
        'python'
      ),
    /Unexpected "2" after statement/u
  );
  console.log(
    `PASS ${engine.name} nested transfers in JavaScript, Python and Ruby`
  );

  for (const target of ['wat', 'jvm', 'llvm', 'nasm', 'gas', 'arm64', 'cil']) {
    for (const [source, from, expected] of [
      [program, 'javascript', runs],
      [skippingUpdate, 'javascript', retryRuns],
      [stride, 'python', strideRuns],
    ]) {
      const machine = engine.translate(source, from, target);
      const roundTrip = engine.translate(machine, target, from);
      engine.assertMeaning(source, machine, from, target);
      engine.assertMeaning(machine, roundTrip, target, from);
      assert.match(roundTrip, /\bcontinue\b/u);
      assertBehavior(observeProgram, machine, target, expected);
      assertBehavior(observeProgram, roundTrip, from, expected);
    }
    console.log(
      `PASS ${engine.name} while, unit and stepped loops in ${target}`
    );
  }
  // A modified counter becomes a while loop. Both the explicit update and
  // the for-loop increment must run before continue.
  const changed =
    'for (let index = 0; index < 7; index++) { console.log(index); index += 2; continue; }\n';
  const changedRuns = [{ stdout: '0\n3\n6\n' }];
  const machine = engine.translate(changed, 'javascript', 'wat');
  const roundTrip = engine.translate(machine, 'wat', 'javascript');
  engine.assertMeaning(changed, machine, 'javascript', 'wat');
  engine.assertMeaning(machine, roundTrip, 'wat', 'javascript');
  assert.match(roundTrip, /\bwhile\b/u);
  assertBehavior(observeProgram, changed, 'javascript', changedRuns);
  assertBehavior(observeProgram, machine, 'wat', changedRuns);
  assertBehavior(observeProgram, roundTrip, 'javascript', changedRuns);
  console.log(`PASS ${engine.name} changed counter before continue in wat`);
  assert.throws(
    () =>
      engine.translate(
        'const limit = 7; for (let index = 0; index < limit; index++) { if (index === 2) { continue; } console.log(index); }\n',
        'javascript',
        'wat'
      ),
    /continue with nonliteral bounds/u
  );
}
