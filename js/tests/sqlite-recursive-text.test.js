import { translationOnly } from './translation-only.js';
import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import task from '../../examples/rosetta/250.json' with { type: 'json' };
import {
  assertBehavior,
  fixtureObserver,
} from '../../scripts/check-rosetta.mjs';
import { checkEquivalence, createTranslator } from '../src/index.js';

const translator = createTranslator();

it('appends recursive text in traversal order', () => {
  for (const from of ['javascript', 'rust']) {
    const source =
      from === 'javascript'
        ? task.source
        : translator.translate(task.source, 'javascript', from);
    const result = checkEquivalence(translator, { source, from, to: 'sql' });
    assert.ok(result.equivalent);
    assert.match(result.translation, /json_extract\(v_utframestack4,/u);
    const readback = checkEquivalence(translator, {
      source: result.translation,
      from: 'sql',
      to: 'javascript',
    });
    assert.ok(readback.equivalent, JSON.stringify(readback.differences));
    if (!translationOnly) {
      const observe = fixtureObserver();
      assertBehavior(observe, result.translation, 'sql', task.runs);
      assertBehavior(observe, readback.translation, 'javascript', task.runs);
    }
  }
});

it('emits initial text and base results on every call and restores caller arguments', () => {
  const source = `function draw(x) {
  if (x === 0) {
    return "leaf";
  }
  let result = "(";
  result += draw(x - 1);
  result = \`\${result}:\${x})\`;
  return result;
}

console.log(draw(2));
console.log(draw(0));
`;
  const sql = translator.translate(source, 'javascript', 'sql');
  const readback = translator.translate(sql, 'sql', 'javascript');
  if (!translationOnly) {
    assertBehavior(fixtureObserver(), readback, 'javascript', [
      { stdout: '((leaf:1):2)\nleaf\n' },
    ]);
  }
  for (const bad of [
    source.replace('draw(2)', 'draw(65)'),
    source.replace('result +=', 'result ='),
  ]) {
    assert.throws(
      () => translator.translate(bad, 'javascript', 'sql'),
      /non-query-program/u
    );
  }
});

it('buffers one terminated line across loop exits without shadowing the counter', () => {
  const source = `let utline = 1;
while (true) {
  process.stdout.write(String(utline));
  if (utline === 3) {
    break;
  }
  process.stdout.write('%, ');
  utline++;
}
console.log('');
`;
  const result = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'sql',
  });
  assert.ok(result.equivalent);
  assert.match(result.translation, /v_utline1/u);
  const readback = checkEquivalence(translator, {
    source: result.translation,
    from: 'sql',
    to: 'javascript',
  });
  assert.ok(readback.equivalent);
  const runs = [{ stdout: '1%, 2%, 3\n' }];
  if (!translationOnly) {
    const observe = fixtureObserver();
    assertBehavior(observe, result.translation, 'sql', runs);
    assertBehavior(observe, readback.translation, 'javascript', runs);
  }
  for (const bad of [
    source.replace("console.log('');", ''),
    source.replace("process.stdout.write('%, ')", "console.log('%, ')"),
  ]) {
    assert.throws(
      () => translator.translate(bad, 'javascript', 'sql'),
      /non-query-program/u
    );
  }
});
