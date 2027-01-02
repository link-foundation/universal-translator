import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { it } from 'test-anywhere';
import {
  assertBehavior,
  checkedTranslation,
  fixtureObserver,
  javascriptEngine,
} from '../../scripts/check-rosetta.mjs';

const engine = javascriptEngine();
function load(id) {
  return JSON.parse(
    readFileSync(
      new URL(`../../examples/rosetta/${id}.json`, import.meta.url),
      'utf8'
    )
  );
}

it('preserves character reads, early returns and literal-bounded searches', () => {
  const observe = fixtureObserver();
  for (const id of [6102, 6114, 6833]) {
    const fixture = load(id);
    const sql = checkedTranslation(engine, fixture.source, 'javascript', 'sql');
    assert.match(sql, /ut_read_character\(\)/u);
    const js = checkedTranslation(engine, sql, 'sql', 'javascript');
    assertBehavior(observe, sql, 'sql', fixture.runs);
    assertBehavior(observe, js, 'javascript', fixture.runs);
  }
});

it('rejects loops that can continue on empty input and private column collisions', () => {
  const { source } = load(6102);
  for (const changed of [
    source.replace('return -1;', 'return 0;'),
    source.replace('guess >= 0', 'guess >= -1'),
    source.replaceAll('secret', 'utscan1result'),
  ]) {
    assert.notEqual(changed, source);
    assert.throws(() => engine.translate(changed, 'javascript', 'sql'));
  }
});
