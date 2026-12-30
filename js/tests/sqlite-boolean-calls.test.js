import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { it } from 'test-anywhere';
import { checkEquivalence, createTranslator } from '../src/index.js';

const translator = createTranslator();

it('preserves ordered boolean calls in SQLite for Rosetta 2330', () => {
  const task = JSON.parse(
    readFileSync(
      new URL('../../examples/rosetta/2330.json', import.meta.url),
      'utf8'
    )
  );
  for (const [from, source] of Object.entries({
    javascript: task.source,
    ...task.sources,
  })) {
    const result = checkEquivalence(translator, { source, from, to: 'sql' });
    assert.ok(result.equivalent);
    assert.match(result.translation, /1 - v_utflag0/u);
  }
});

it('checks each boolean parameter and detects a changed SQL guard', () => {
  const source =
    'function choose(x,y){if(!x){return 9;} if(y){return 7;} return 4;} const ok=true; console.log(choose(ok,!ok)); console.log(choose(!ok,ok));';
  const check = (translation) =>
    checkEquivalence(translator, {
      source,
      from: 'javascript',
      to: 'sql',
      translation,
    });
  const result = check();
  assert.ok(result.equivalent);
  const changed = result.translation.replace('1 - v_utflag0', '0 - v_utflag0');
  assert.equal(check(changed).equivalent, false);
});

it('guards predicate output on both sides of short-circuit calls in SQLite', () => {
  const task = JSON.parse(
    readFileSync(
      new URL('../../examples/rosetta/5351.json', import.meta.url),
      'utf8'
    )
  );
  for (const [from, source] of Object.entries({
    javascript: task.source,
    ...task.sources,
  })) {
    const check = (translation) =>
      checkEquivalence(translator, { source, from, to: 'sql', translation });
    const result = check();
    assert.ok(result.equivalent, from);
    assert.match(result.translation, /v_utflag1 = 0/u);
    const changed = result.translation.replace(
      'v_utflag0 = 1',
      'v_utflag0 = 0'
    );
    assert.equal(check(changed).equivalent, false);
  }
});
