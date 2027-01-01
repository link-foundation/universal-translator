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
const task = JSON.parse(
  readFileSync(
    new URL('../../examples/rosetta/11500.json', import.meta.url),
    'utf8'
  )
);

it('keeps SQL reads and draws in order through automatic turns', () => {
  const observe = fixtureObserver();
  for (const [from, source] of Object.entries({
    javascript: task.source,
    rust: task.sources.rust,
  })) {
    const sql = checkedTranslation(engine, source, from, 'sql');
    assert.match(sql, /ut_random_below\(6\)/u);
    assert.match(sql, /json_extract\(a_board/u);
    const js = checkedTranslation(engine, sql, 'sql', 'javascript');
    assertBehavior(observe, sql, 'sql', task.runs);
    assertBehavior(observe, js, 'javascript', task.runs);
  }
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
