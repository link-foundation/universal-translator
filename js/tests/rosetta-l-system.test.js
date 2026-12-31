import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import { lsystem, systems } from '../../examples/rosetta/priority/l-system.mjs';
import { functionFixture } from '../../examples/rosetta/priority/functions.mjs';
import fixture from '../../examples/rosetta/20396.json' with { type: 'json' };
import {
  fixtureObserver,
  javascriptEngine,
  verifySource,
} from '../../scripts/check-rosetta.mjs';

it('rewrites a whole generation before interpreting the resulting word', () => {
  const commands = {
    '+': (n) => n + 1,
    '-': (n) => n - 1,
    '*': (n) => n * 2,
  };
  const words = [];
  const results = systems.map(([seed, rules, steps, actions]) => {
    let word = seed;
    for (let i = 0; i < steps; i++) {
      word = Array.from(word, (letter) => rules[letter] ?? letter).join('');
    }
    words.push(word);
    return [...word].reduce((n, letter) => commands[actions[letter]](n), 0);
  });
  assert.deepEqual(words, [
    'MIMMIMIM',
    'ABABA',
    'XXXX-XXXX',
    'AO',
    'ΩZ',
    'ΩΩΩΩΩΩΩΩ',
    '',
  ]);
  assert.deepEqual(results, lsystem.expected);
  assert.deepEqual(functionFixture(lsystem), fixture);
});

it('reads independent L-system implementations with both word orders', () => {
  const engine = javascriptEngine();
  const observe = fixtureObserver();
  for (const profile of ['javascript', 'python', 'rust', 'go']) {
    verifySource(fixture, profile, engine, observe);
  }
});
