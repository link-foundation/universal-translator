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
const targets = ['lua', 'lua@5.1', 'scala', 'scala@2.9'];
const [, , rust] = process.argv;
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
assert.equal(observeProgram(source, 'javascript', {}).stdout, expected);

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
}
process.exitCode = failures ? 1 : 0;
