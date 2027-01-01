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
const task = load(11500);
const replies = load(11933);

function checkTurns(fixture, bound) {
  const observe = fixtureObserver();
  for (const [from, source] of Object.entries({
    javascript: fixture.source,
    ...fixture.sources,
  })) {
    const sql = checkedTranslation(engine, source, from, 'sql');
    assert.ok(sql.includes(`ut_random_below(${bound})`));
    assert.match(sql, /json_extract\(/u);
    const js = checkedTranslation(engine, sql, 'sql', 'javascript');
    assertBehavior(observe, sql, 'sql', fixture.runs);
    assertBehavior(observe, js, 'javascript', fixture.runs);
  }
}

it('keeps SQL reads and draws in order through automatic turns', () => {
  checkTurns(task, 6);
});

it('checks direct and saved random indices into text arrays', () => {
  checkTurns(replies, 20);
  const overrun = replies.source.replace('* 20', '* 21');
  assert.notEqual(overrun, replies.source);
  assert.throws(() => engine.translate(overrun, 'javascript', 'sql'));
});

it('rejects unsafe array paths, stalled turns and duplicate draws', () => {
  for (const source of [
    task.source.replace('roll <= 30', 'roll <= 31'),
    task.source.replace('1 - side', '2 - side'),
    task.source.replace('1 - side', '1'),
    task.source.replace('command === ""', 'command === "end"'),
    task.source.replace('* 6) + 1', '* 6) + Math.floor(Math.random() * 2)'),
  ]) {
    assert.notEqual(source, task.source);
    assert.throws(() => engine.translate(source, 'javascript', 'sql'));
  }
});

it('revalidates the index guard and draw bound on SQL input', () => {
  const sql = checkedTranslation(engine, task.source, 'javascript', 'sql');
  for (const tampered of [
    sql.replace('<= 30', '<= 31'),
    sql.replace('ut_random_below(6)', 'ut_random_below(0)'),
  ]) {
    assert.notEqual(sql, tampered);
    assert.throws(() => engine.translate(tampered, 'sql', 'javascript'));
  }
});
