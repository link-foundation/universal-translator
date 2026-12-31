import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import { recordSearch } from '../../examples/rosetta/priority/record-search.mjs';
import { functionFixture } from '../../examples/rosetta/priority/functions.mjs';
import fixture from '../../examples/rosetta/10826.json' with { type: 'json' };
import {
  fixtureObserver,
  javascriptEngine,
  verifySource,
} from '../../scripts/check-rosetta.mjs';

it('finds the first matching record without assuming a population order', () => {
  const results = recordSearch.inputs.map(
    ([names, counts, kind, key, limit]) => {
      const rows = names.map((name, index) => ({
        name,
        population: counts[index],
      }));
      const predicates = [
        (row) => row.name === key,
        (row) => row.population < limit,
        (row) => row.name.startsWith(key),
      ];
      const i = rows.findIndex(predicates[kind]);
      if (i < 0) {
        return 'missing';
      }
      return [String(i), rows[i].name, (rows[i].population / 100).toFixed(2)][
        kind
      ];
    }
  );
  assert.deepEqual(recordSearch.expected, results);
  assert.deepEqual(functionFixture(recordSearch), fixture);
});

it('preserves record queries in four independently written programs', () => {
  const engine = javascriptEngine();
  const observe = fixtureObserver();
  for (const profile of ['javascript', 'python', 'rust', 'go']) {
    verifySource(fixture, profile, engine, observe);
  }
});
