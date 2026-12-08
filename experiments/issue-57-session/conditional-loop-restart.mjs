import assert from 'node:assert/strict';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { javascriptEngine, rustEngine } from '../../scripts/check-rosetta.mjs';

const source = `for (let outer = 1; outer < 5; outer++) {
  for (let inner = 1; inner < 5; inner++) {
    if (inner % 2 === 0) {
      continue;
    }
    process.stdout.write(String(outer) + ":" + String(inner) + " ");
  }
  if (outer === 2) {
    console.log("two");
    continue;
  }
  if (outer === 3) {
    console.log("three");
    continue;
  }
  console.log(outer);
  if (outer === 4) {
    console.log("last");
    continue;
  }
}
`;
const expected = '1:1 1:3 1\n2:1 2:3 two\n3:1 3:3 three\n4:1 4:3 4\nlast\n';
const restartAndExit = `let term = 0;
while (term < 8) {
  term = term + 1;
  if (term === 3) {
    continue;
  }
  if (term === 6) {
    break;
  }
  console.log(term);
}
`;
const exitExpected = '1\n2\n4\n5\n';
const targets = ['ada', 'lean', 'lua', 'lua@5.1', 'rocq', 'scala', 'scala@2.9'];
const [, , rust] = process.argv;
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
assert.equal(observeProgram(source, 'javascript', {}).stdout, expected);
assert.equal(
  observeProgram(restartAndExit, 'javascript', {}).stdout,
  exitExpected
);

let failures = 0;
for (const engine of engines) {
  for (const target of targets) {
    try {
      const translated = engine.translate(source, 'javascript', target);
      assert.equal(observeProgram(translated, target, {}).stdout, expected);
      engine.assertMeaning(source, translated, 'javascript', target);
      const restored = engine.translate(translated, target, 'javascript');
      assert.equal(observeProgram(restored, 'javascript', {}).stdout, expected);
      engine.assertMeaning(translated, restored, target, 'javascript');
      assert.throws(() =>
        engine.assertMeaning(
          source.replace('continue;', 'break;'),
          translated,
          'javascript',
          target
        )
      );
      console.log(`PASS ${engine.name} ${target} conditional loop restart`);
    } catch (error) {
      console.error(
        `FAIL ${engine.name} ${target} conditional loop restart: ${error.message}`
      );
      failures += 1;
    }
  }
  for (const target of ['ada', 'lean']) {
    const translated = engine.translate(restartAndExit, 'javascript', target);
    const native =
      target === 'ada'
        ? translated.replace(
            /if (\w+ = 6) then\s+exit;\s+end if;/u,
            'exit when $1;'
          )
        : translated;
    if (target === 'ada') {
      assert.match(native, /exit when term = 6;/iu);
    }
    assert.equal(observeProgram(native, target, {}).stdout, exitExpected);
    engine.assertMeaning(restartAndExit, native, 'javascript', target);
    const restored = engine.translate(native, target, 'javascript');
    engine.assertMeaning(native, restored, target, 'javascript');
    assert.equal(
      observeProgram(restored, 'javascript', {}).stdout,
      exitExpected
    );
    console.log(`PASS ${engine.name} ${target} while restart and exit`);
  }
}
process.exitCode = failures ? 1 : 0;
