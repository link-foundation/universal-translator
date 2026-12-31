import { it } from 'test-anywhere';
import assert from 'node:assert/strict';
import { checkEquivalence, createTranslator } from '../src/index.js';
import {
  assertBehavior,
  fixtureObserver,
} from '../../scripts/check-rosetta.mjs';
import { translationOnly } from './translation-only.js';
import directories from '../../examples/rosetta/10265.json' with { type: 'json' };
import walk from '../../examples/rosetta/252.json' with { type: 'json' };

const t = createTranslator();
function roundTrip({ source, runs }) {
  const result = checkEquivalence(t, { source, from: 'javascript', to: 'sql' });
  assert.ok(result.equivalent, JSON.stringify(result.differences));
  const sql = result.translation;
  const back = checkEquivalence(t, {
    source: sql,
    from: 'sql',
    to: 'javascript',
  });
  assert.ok(back.equivalent, JSON.stringify(back.differences));
  if (!translationOnly) {
    const observe = fixtureObserver();
    assertBehavior(observe, sql, 'sql', runs);
    assertBehavior(observe, back.translation, 'javascript', runs);
  }
  return sql;
}

it('creates each prefix in order across repeated Unicode directory calls', () => {
  const sql = roundTrip(directories);
  assert.equal(sql.match(/ut_make_directory\(/gu)?.length, 6);
});

it('filters directory entries by argument without following symbolic links', () => {
  const sql = roundTrip(walk);
  assert.match(sql, /NOT ut_is_symlink\(/u);
  assert.match(sql, /ut_scalar_slice\(/u);
});

it('rejects references to a previous invocation and recursive path calls', () => {
  for (const edit of [
    directories.source.replace('makeDirectory(path);', 'mkdirs(path);'),
    walk.source.replace('listDirectory(folder)', 'listDirectory(args[0])'),
  ]) {
    assert.throws(() => t.translate(edit, 'javascript', 'sql'));
  }
});

it('rejects a path loop whose guard cannot prove termination on EOF', () => {
  const source = `import { readLine, isFile } from "./common-library.mjs";
while (!isFile("stop")) {
  const line = readLine();
  console.log(line);
}`;
  assert.throws(
    () => t.translate(source, 'javascript', 'sql'),
    /sql does not support/u
  );
});
