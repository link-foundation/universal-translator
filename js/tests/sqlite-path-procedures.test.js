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
import rewrite from '../../examples/rosetta/6122.json' with { type: 'json' };
import remove from '../../examples/rosetta/7424.json' with { type: 'json' };
import config from '../../examples/rosetta/6683.json' with { type: 'json' };
import update from '../../examples/rosetta/7117.json' with { type: 'json' };
import paragraphs from '../../examples/rosetta/14165.json' with { type: 'json' };
import counts from '../../examples/rosetta/20589.json' with { type: 'json' };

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

it('returns a replacement count after each whole-file write', () => {
  const sql = roundTrip(rewrite);
  assert.match(sql, /ut_read_file\(t_path\)/u);
  assert.match(sql, /ut_write\(ut_write_file\(/u);
  for (const source of [
    rewrite.source.replace('i += 15;', 'i += 0;'),
    rewrite.source.replace('i++;', 'i--;'),
    rewrite.source.replace('start = i;', 'i = 0;'),
    rewrite.source.replace('readFile(path)', 'readFile("other.txt")'),
  ]) {
    assert.notEqual(source, rewrite.source);
    assert.throws(() => t.translate(source, 'javascript', 'sql'));
  }
});

it('binds the requested line range separately and can return before writing', () => {
  const sql = roundTrip(remove);
  for (const changed of [
    sql.replace("'middle.txt', 2, 1", "'middle.txt', 2, NULL"),
    sql.replaceAll('ut_write(ut_write_file(', 'ut_emit(ut_write_file('),
    sql.replaceAll('ut_read_file(t_path)', 'ut_read_file(t_result)'),
  ]) {
    assert.notEqual(sql, changed);
    assert.throws(() => t.toMeta(changed, 'sql'));
  }
});

it('keeps the contents and order of repeated file edits', () => {
  roundTrip({
    source: rewrite.source.replaceAll(/"[bc]\.txt"/gu, '"a.txt"'),
    runs: [
      {
        files: { 'a.txt': '🍏\r\nGoodbye London!\0Goodbye London!\r' },
        written: { 'a.txt': '🍏\r\nHello New York!\0Hello New York!\r' },
        stdout: '2\n0\n0\n',
      },
      { files: { 'a.txt': '' }, written: { 'a.txt': '' }, stdout: '0\n0\n0\n' },
    ],
  });
});

it('keeps row cursors advancing and bounds reads before synthetic final rows', () => {
  roundTrip(config);
  roundTrip(update);
  roundTrip(paragraphs);
  for (const [task, before, after] of [
    [config, 'while (p <= n) {', 'while (p <= n) { p = 0;'],
    [config, 'p < n &&', 'p < n ||'],
    [update, 'j + width <= size', 'j + width <= known'],
    [paragraphs, 'if (i < lines.length)', 'if (i <= lines.length)'],
    [paragraphs, 'let i = 0', 'let i = -1'],
    [paragraphs, 'pos++;', 'if (pos > 1) pos = 0; pos++;'],
    [paragraphs, 'let j = pos', 'let j = -1'],
  ]) {
    const changed = task.source.replace(before, after);
    assert.notEqual(changed, task.source);
    assert.throws(
      () => t.translate(changed, 'javascript', 'sql'),
      /sql does not support/u
    );
  }
});

it('binds file, literal alphabet and threshold independently for each line scan', () => {
  const sql = roundTrip(counts);
  const changed = sql.replaceAll(
    'ut_read_file_lines(t_path)',
    'ut_read_file_lines(t_letters)'
  );
  assert.notEqual(changed, sql);
  assert.throws(() => t.toMeta(changed, 'sql'));
  assert.throws(() =>
    t.translate(
      counts.source.replace('readFileLines(path)', 'readFileLines(letters)'),
      'javascript',
      'sql'
    )
  );
});
