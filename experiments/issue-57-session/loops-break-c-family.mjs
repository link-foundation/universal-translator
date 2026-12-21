import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import task from '../../examples/rosetta/2206.json' with { type: 'json' };
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  javascriptEngine,
  rustEngine,
  verifyContract,
} from '../../scripts/check-rosetta.mjs';

const extensions = { c: 'c', cpp: 'cpp', objc: 'm' };
const targets = Object.keys(extensions);
const rust = process.argv[2];
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
for (const [target, extension] of Object.entries(extensions)) {
  const file = new URL(
    `../../examples/rosetta/loops-break/draw-until-ten.${extension}`,
    import.meta.url
  );
  assert.equal(readFileSync(file, 'utf8'), task.sources[target]);
}
const failures = [];
verifyContract(
  task,
  { title: 'Loops/Break' },
  engines,
  (failure) => failures.push(failure),
  targets,
  { formats: [] }
);
assert.deepEqual(failures, [], failures.join('\n'));
console.log(
  `PASS ${engines.map(({ name }) => name).join(' and ')} native execution and recursive read-back for C, C++ and Objective-C`
);

for (const target of targets) {
  const source = task.sources[target];
  for (const { bound, values, error } of [
    { bound: 19, values: [10], error: /bound differs/u },
    { bound: 20, values: [0], error: /fixture exhaustion/u },
    { bound: 20, values: [10, 0], error: /unused random draws/u },
  ]) {
    assert.throws(
      () => observeProgram(source, target, { randomDraws: { bound, values } }),
      error
    );
  }
  const { randomDraws } = task.runs[0];
  assert.throws(
    () =>
      observeProgram(
        '#include <stdlib.h>\nint main(void) { _Exit(0); }\n',
        target,
        { randomDraws }
      ),
    /unused random draws/u
  );
  const print =
    target === 'cpp'
      ? 'std::cout << sample << std::endl;'
      : 'printf("%d\\n", sample);';
  const defaultSource = source.replace(
    /int main\([\s\S]*$/u,
    `int main(void) {
      for (int i = 0; i < 8; ++i) {
        int sample = ut_random_below2(20);
        ${print}
      }
      return 0;
    }\n`
  );
  const { stdout } = observeProgram(defaultSource, target, {});
  const draws = stdout.trim().split('\n').map(Number);
  assert.equal(draws.length, 8);
  assert.ok(
    draws.every((draw) => Number.isInteger(draw) && draw >= 0 && draw < 20)
  );
  console.log(`PASS ${target} validates native replay and default bounds`);

  const forged = source.replace('sample % bound', '1');
  assert.notEqual(forged, source);
  for (const engine of engines) {
    assert.throws(() => engine.translate(forged, target, 'javascript'));
    console.log(`PASS ${engine.name} rejects a modified ${target} draw helper`);
  }
}

const objc = `#include <objpak.h>\n${task.sources.objc}`;
for (const fixture of task.runs) {
  assert.equal(observeProgram(objc, 'objc', fixture).stdout, fixture.stdout);
}
assert.throws(
  () =>
    observeProgram(objc, 'objc', {
      randomDraws: { bound: 20, values: [10, 0] },
    }),
  /unused random draws/u
);
console.log('PASS ObjPak sources also observe and validate the native tape');
