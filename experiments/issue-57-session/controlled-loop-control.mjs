import assert from 'node:assert/strict';
import { naturalLanguage } from '../../js/src/natural/catalog.js';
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
const engines = [
  javascriptEngine(),
  ...(process.argv[2] ? [rustEngine(process.argv[2])] : []),
];

for (const engine of engines) {
  for (const id of ['english', 'english-asd-ste100', 'arabic']) {
    const profile = naturalLanguage(id);
    const controlled = engine.translate(program, 'javascript', id);
    engine.assertMeaning(program, controlled, 'javascript', id);
    const roundTrip = engine.translate(controlled, id, 'javascript');
    engine.assertMeaning(controlled, roundTrip, id, 'javascript');
    assert.match(roundTrip, /\bbreak\b/u);
    assert.match(roundTrip, /\bcontinue\b/u);
    assertBehavior(observeProgram, roundTrip, 'javascript', runs);
    for (const action of ['break', 'continue']) {
      const instruction = profile.templates[`${action}-loop`][0];
      assert.throws(
        () =>
          engine.translate(
            `${instruction}${profile.sentenceEnd}\n`,
            id,
            'javascript'
          ),
        /requires an enclosing loop/u
      );
    }
    console.log(`PASS ${engine.name} nearest-loop transfers in ${id}`);
  }
}
