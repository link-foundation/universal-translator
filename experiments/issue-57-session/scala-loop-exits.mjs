import assert from 'node:assert/strict';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { javascriptEngine, rustEngine } from '../../scripts/check-rosetta.mjs';

const rust = process.argv[2];
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
const source = `let remaining = 2;
let utLoopExit1 = 0;
let total = utLoopExit1;
while (remaining > 0) {
    while (true) {
        total += 3;
        break;
    }
    if (total >= 6) {
        break;
    }
    remaining -= 1;
}
for (let index = 0; index < 3; index += 1) {
    total += index;
    if (index == 1) {
        break;
    }
}
console.log(total);
`;

const binding = /val (\w+) = new _root_\.scala\.util\.control\.Breaks/u;
for (const engine of engines) {
  for (const language of ['scala', 'scala@2.9']) {
    const written = engine.translate(source, 'javascript', language);
    assert.equal(observeProgram(written, language, {}).stdout, '7\n');
    engine.assertMeaning(written, source, language);
    const [, outer] = written.match(binding);
    assert.notEqual(outer, 'utLoopExit1');
    const shadowed = written.replace(
      `${outer}.break()`,
      `val ${outer} = new _root_.scala.util.control.Breaks\n        ${outer}.break()`
    );
    const crossing = written.replace(/(\w+)\.break\(\)/u, `${outer}.break()`);
    const escaping = written.replace(
      `${outer}.break()`,
      `println(${outer})\n        ${outer}.break()`
    );
    for (const forged of [shadowed, crossing, escaping]) {
      assert.notEqual(forged, written);
      assert.throws(() => engine.assertMeaning(forged, source, language));
    }
    assert.throws(
      () =>
        engine.translate(
          'while (true) { try { break; } catch (error) { console.log(0); } }',
          'javascript',
          language
        ),
      /Cannot emit Scala loop exit inside a protected statement/u
    );
    console.log(`PASS ${engine.name} ${language} nearest loop exits`);
  }
}
