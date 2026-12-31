// A list owns each stored string even if its caller reuses the source.
import assert from 'node:assert/strict';
import {
  javascriptEngine,
  rustEngine,
  assertBehavior,
  fixtureObserver,
} from '../../scripts/check-rosetta.mjs';

const source = `const words = ["", ""];
const word = "elm";
words[0] = word;
words[1] = words[0];
console.log(word);
console.log(words[1]);`;
const profiles = process.argv.slice(2);
const engines = [javascriptEngine()];
if (process.env.UT_RUST) {
  engines.push(rustEngine(process.env.UT_RUST));
}
for (const engine of engines) {
  for (const id of profiles.length ? profiles : ['kova', 'blood']) {
    const stored = engine.translate(source, 'javascript', id);
    assert.match(stored, /words\[0\] = word\.clone\(\)/u);
    assert.match(stored, /words\[1\] = words\[0\]\.clone\(\)/u);
    const readback = engine.translate(stored, id, 'javascript');
    const runs = [{ stdout: 'elm\nelm\n' }];
    assertBehavior(fixtureObserver(), stored, id, runs);
    assertBehavior(fixtureObserver(), readback, 'javascript', runs);
    console.log(id, 'list stores and readback passed');
  }
}
