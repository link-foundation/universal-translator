// Pass target names to exercise installed toolchains in addition to the
// source checks for all scalar runners.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { effectInputs } from '../../examples/rosetta/priority/classic-effects.mjs';
import { scalarReplaySource } from '../../examples/programs/scalar-random.mjs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';

const targets = process.argv.slice(2);
for (const page of [2206, 22873]) {
  const { runs } = JSON.parse(
    readFileSync(
      new URL(`../../examples/rosetta/${page}.json`, import.meta.url)
    )
  );
  const inputs = effectInputs(page);
  for (const [id, source] of Object.entries(inputs)) {
    const replay = scalarReplaySource(id, source, runs[0].randomDraws);
    assert.match(replay, /random-progress/u);
    assert.doesNotMatch(
      replay,
      /randomRIO|rand\.below|random::below|:rand\.uniform|rand\(bound|RandomState/u
    );
  }
  for (const target of targets) {
    const source = inputs[target];
    assert.ok(source, target);
    for (const run of runs) {
      assert.equal(observeProgram(source, target, run).stdout, run.stdout);
    }
    if (page === 22873) {
      const { bound, values } = runs[0].randomDraws;
      const check = (randomDraws) =>
        observeProgram(source, target, { randomDraws });
      assert.throws(
        () => check({ bound: bound + 1, values }),
        /bound differs/u
      );
      assert.throws(
        () => check({ bound, values: values.slice(1) }),
        /exhaustion/u
      );
      assert.throws(
        () => check({ bound, values: [...values, 0] }),
        /unused random draws/u
      );
    }
  }
}
