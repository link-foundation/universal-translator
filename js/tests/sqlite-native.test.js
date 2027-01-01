import { translationOnly } from './translation-only.js';
import { Buffer } from 'node:buffer';
import { describe, it } from 'test-anywhere';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkEquivalence, createTranslator } from '../src/index.js';
import { createSqliteRunner } from '../../examples/programs/sqlite-source.mjs';

const translator = createTranslator();
function check(file, change = (source) => source) {
  const source = change(
    readFileSync(
      new URL(`../../examples/programs/library/${file}`, import.meta.url),
      'utf8'
    )
  );
  const result = checkEquivalence(translator, {
    source,
    from: file.endsWith('.cpp') ? 'cpp' : 'c',
    to: 'sql',
  });
  assert.ok(result.equivalent, JSON.stringify(result.differences));
  return result.translation;
}

function execute(sql, input = '', args = [], status = 0) {
  const directory = mkdtempSync(join(tmpdir(), 'ut-sql-'));
  try {
    const file = join(directory, 'program.sql');
    writeFileSync(file, sql);
    const runner = createSqliteRunner({
      source: fileURLToPath(
        new URL('../../common-library/sqlite_random.c', import.meta.url)
      ),
      run: execFileSync,
      executeNativeReplay: (_file, command, parameters, execution) =>
        spawnSync(command, parameters, {
          input: execution.input,
          encoding: Buffer.isBuffer(input) ? null : 'utf8',
        }),
    });
    const result = runner.run(file, undefined, { input, args });
    assert.equal(result.status, status, result.stderr);
    return result.stdout;
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

describe('SQLite native library operations', () => {
  const outputs = {
    'bound-initializer': 'layout 3\n',
    characters: "97\na\nA\\'\n65\n1 1\nabc!\n5 8\n",
    'container-initialization': '0\n7\n',
    'direct-initialization': 'eady)a 2\n',
    'file-scope': '10\n11\n',
    'fixed-array': '3 apple[] 2 3 0\n',
    'scoped-library': '1\n',
    'string-initialization': 'Hello, world!\n',
    'string-length': '4 4 4 1 0\n',
    template: '1\n7\n',
  };
  for (const [id, expected] of Object.entries(outputs)) {
    it(`executes ${id}`, () => {
      const sql = check(`cpp-${id}.cpp`);
      if (!translationOnly) {
        assert.equal(execute(sql), expected);
      }
    });
  }
  it('copies unframed bytes and keeps EOF distinct', () => {
    const input = Buffer.from([0, 255, 254, 65, 13, 10, 42]);
    const sql = check('c-stdio-stream.c', (s) => s.replaceAll('byte', 'ch'));
    if (!translationOnly) {
      assert.deepEqual(execute(sql, input), input);
    }
  });
  it('binds argv as data and propagates the guard status', () => {
    const sql = check('c-command-line.c');
    if (!translationOnly) {
      assert.equal(execute(sql, '', ["it's", '.quit']), ".quit\nit's\n");
      assert.equal(execute(sql, '', [], 7), 'Supply exactly two arguments.\n');
    }
  });
  it('checks changed argc and argv indices together', () => {
    const sql = check('c-command-line.c', (s) =>
      s
        .replace('!= 3', '!= 4')
        .replace('[2]', '[3]')
        .replaceAll('argument_values', 'args')
    );
    if (!translationOnly) {
      assert.equal(execute(sql, '', ['one', 'two', 'three']), 'three\none\n');
    }
    assert.throws(() =>
      translator.toMeta(sql.replace('(3 - 1)', '(4 - 1)'), 'sql')
    );
  });
  it('extracts words and decimal integers across lines', () => {
    const sql = check('cpp-stream-extraction.cpp');
    if (!translationOnly) {
      assert.equal(execute(sql, '  水\t\n-32xx'), '水 -32\n');
      assert.equal(execute(sql, 'empty 0'), 'empty\n');
    }
  });
  it('uses changed operands and rejects conflicting repeated slots', () => {
    const sql = check('cpp-string-initialization.cpp', (s) =>
      s.replaceAll('3', '9').replace('Hello', 'It’s')
    );
    if (!translationOnly) {
      assert.equal(execute(sql), 'It’s, world!\n');
    }
    assert.throws(() =>
      translator.toMeta(sql.replace('zeroblob(9)', 'zeroblob(2)'), 'sql')
    );
    const scoped = check('cpp-scoped-library.cpp', (s) =>
      s.replace('"versal"', '"not there"')
    );
    if (!translationOnly) {
      assert.equal(execute(scoped), '0\n');
    }
    const template = check('cpp-template.cpp', (s) =>
      s.replace('-2', '0').replace('2, 7', '2, 8')
    );
    if (!translationOnly) {
      assert.equal(execute(template), '0\n8\n');
    }
  });
});

describe('SQLite Unicode character streams', () => {
  function translate(page) {
    const { source } = JSON.parse(
      readFileSync(
        new URL(`../../examples/rosetta/${page}.json`, import.meta.url),
        'utf8'
      )
    );
    const result = checkEquivalence(translator, {
      source,
      from: 'javascript',
      to: 'sql',
    });
    assert.ok(result.equivalent, JSON.stringify(result.differences));
    return result.translation;
  }
  it('counts words across CRLF, tabs and a final unterminated word', () => {
    const sql = translate(955);
    assert.match(sql, /char\(10\)/u);
    if (!translationOnly) {
      assert.equal(execute(sql, ' One\r\ntwo\t三 𝄞'), '4\n');
      assert.equal(execute(sql), '0\n');
    }
    assert.throws(() =>
      translator.toMeta(sql.replace('char(10)', 'char(11)'), 'sql')
    );
  });
  it('rejects a truncated UTF-8 scalar at EOF', () => {
    const program = translate(12142);
    if (!translationOnly) {
      assert.deepEqual(
        execute(program, Buffer.from([0xf0, 0x9f]), [], 1),
        Buffer.alloc(0)
      );
    }
  });
  for (const [page, newline] of [
    [12142, false],
    [9350, true],
  ]) {
    it(`preserves every scalar and output boundary on page ${page}`, () => {
      const sql = translate(page);
      assert.equal(sql.match(/ut_read_character\(\)/gu)?.length, 2);
      const input = 'a\0é日𝄞\r\n';
      if (!translationOnly) {
        assert.equal(
          execute(sql, input),
          newline ? Array.from(input, (c) => `${c}\n`).join('') : input
        );
        assert.equal(execute(sql), '');
      }
      assert.throws(() =>
        translator.toMeta(sql.replaceAll('ut_read_character()', "''"), 'sql')
      );
      assert.throws(() =>
        translator.toMeta(sql.replace(/ut_(?:emit|write)\(/u, 'length('), 'sql')
      );
    });
  }
});

it('stops a file rewrite before a missing or malformed UTF-8 input can be overwritten', () => {
  if (translationOnly) {
    return;
  }
  const directory = mkdtempSync(join(tmpdir(), 'ut-read-'));
  try {
    const path = join(directory, 'input.txt');
    const literal = `'${path.replaceAll("'", "''")}'`;
    const sql = `SELECT ut_write_file(${literal}, ut_read_file(${literal}));`;
    assert.equal(execute(sql, '', [], 1), '');
    assert.throws(() => readFileSync(path), { code: 'ENOENT' });
    const malformed = Buffer.from([65, 0xf0, 0x9f]);
    writeFileSync(path, malformed);
    assert.equal(execute(sql, '', [], 1), '');
    assert.deepEqual(readFileSync(path), malformed);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

it('only shortens existing regular files and preserves calls with different arguments', async () => {
  const { source, runs } = (
    await import('../../examples/rosetta/7456.json', {
      with: { type: 'json' },
    })
  ).default;
  const { translation, equivalent } = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'sql',
  });
  assert.ok(equivalent);
  assert.match(translation, /ut_try_truncate_file\(t_path, i_size\)/u);
  if (!translationOnly) {
    const { assertBehavior } = await import('../../scripts/check-rosetta.mjs');
    const { observeProgram } =
      await import('../../examples/programs/verify-native.mjs');
    assertBehavior(observeProgram, translation, 'sql', runs);
    const repeated = checkEquivalence(translator, {
      source: source.replace('"erase.bin", 0', '"data.bin", 3'),
      from: 'javascript',
      to: 'sql',
    });
    assert.ok(repeated.equivalent);
    assertBehavior(observeProgram, repeated.translation, 'sql', [
      {
        files: { 'data.bin': 'abcdef' },
        written: { 'data.bin': 'abc' },
        stdout: '1\n0\n0\n0\n',
      },
    ]);
  }
  for (const bad of [
    translation.replace("'data.bin', 3", "3, 'data.bin'"),
    translation.replace("'erase.bin', 0", "'erase.bin', NULL"),
    translation.replace('t_path, i_size)', 't_path, t_path)'),
    translation.replaceAll(
      'ut_try_truncate_file(t_path, i_size)',
      '(ut_try_truncate_file(t_path, i_size) AND (i_size >= 0))'
    ),
  ]) {
    assert.notEqual(translation, bad);
    assert.throws(() => translator.toMeta(bad, 'sql'));
  }
});
