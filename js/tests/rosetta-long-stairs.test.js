import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { it } from 'test-anywhere';
import { longStairs } from '../../examples/rosetta/integer-search/long-stairs.mjs';
import { sampler } from '../../examples/rosetta/integer-search/sampling.mjs';
import { integerInputs } from '../../examples/rosetta/priority/supplemental.mjs';
import {
  fixtureObserver,
  javascriptEngine,
  verifySource,
} from '../../scripts/check-rosetta.mjs';

it('replays the climb on a physical list of steps for seconds 600 through 609', () => {
  const draw = sampler();
  const stairs = Array.from({ length: 100 }, () => ({}));
  const counts = [];
  let climbed = 0;
  for (let second = 1; second <= 609; second++) {
    const occupied = stairs[climbed];
    assert.ok(occupied, 'the climber must still be on the stairs');
    for (let insert = 0; insert < 5; insert++) {
      stairs.splice(1 + draw(stairs.length - 1), 0, {});
    }
    climbed = stairs.indexOf(occupied) + 1;
    if (second >= 600) {
      counts.push(climbed, stairs.length - climbed);
    }
  }
  assert.deepEqual(counts, longStairs.expected);
});

it('preserves the rejection loop across the supplemental input profiles', () => {
  const fixture = JSON.parse(
    readFileSync(
      new URL('../../examples/rosetta/13995.json', import.meta.url),
      'utf8'
    )
  );
  const inputs = integerInputs(fixture.sources.python);
  Object.assign(fixture.sources, inputs);
  const engine = javascriptEngine();
  const observe = fixtureObserver();
  for (const id of Object.keys(inputs)) {
    verifySource(fixture, id, engine, observe);
  }
});
