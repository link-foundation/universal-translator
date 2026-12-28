import { itNative } from './translation-only.js';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'test-anywhere';
import {
  ioFixtures,
  isFixturePath,
} from '../../examples/programs/io-fixtures.mjs';
import { createTranslator } from '../src/index.js';
import { termsOf } from '../src/meta/ontology.js';
import { meaningDifference } from '../src/meta/tree.js';

const translator = createTranslator();

it('preserves a numeric status without an implicit Ada line terminator', () => {
  const status = 'process.stdout.write(String(0));';
  expect(translator.translate(status, 'javascript', 'ada')).toContain(
    'GNAT.IO.Put (GNAT.IO.Standard_Output, 0);'
  );
});

it('preserves the numeric WebAssembly file status without adding a GML newline', () => {
  const status = 'process.stdout.write(String(0));';
  const gml = translator.translate(status, 'javascript', 'gml');
  expect(gml).toContain('ut_print_integer(0);');
  expect(translator.translate(gml, 'gml', 'javascript').trim()).toBe(status);
});

it('allows spaces inside fixture names and keeps path components local', () => {
  expect(isFixturePath('tree one/café  two.txt')).toBe(true);
  for (const name of [
    ' leading',
    'trailing ',
    'a /b',
    'a/ b',
    'a\tb',
    '../file',
    'a/../file',
    'a//file',
    '/file',
    'a\\b',
  ]) {
    expect(isFixturePath(name)).toBe(false);
  }
});

describe('file buffers', () => {
  it('keeps a Zig file slice reassignable when its binding changes', () => {
    const source =
      'import { readFileBytes, writeFileBytes } from "./common-library.mjs";\nlet bytes = readFileBytes("in");\nbytes = readFileBytes("more");\nwriteFileBytes("out", bytes);';
    const meta = translator.toMeta(source, 'javascript');
    const zig = translator.fromMeta(meta, 'zig', { from: 'javascript' });
    expect(zig).toContain('var bytes = common_library.readFileBytes("in");');
    expect(meaningDifference(meta, translator.toMeta(zig, 'zig'))).toBe(
      undefined
    );
  });

  it('distinguishes a MATLAB path variable from the script directory', () => {
    const statement =
      "source(fullfile(fileparts(mfilename('fullpath')), 'common_library.m'));";
    for (const [prefix, bound] of [
      [statement, true],
      [statement.replace("'fullpath'", 'fullpath'), false],
      ["source('common_library.m');", false],
    ]) {
      const meta = translator.toMeta(
        `1;\n${prefix}\nwrite_file_bytes('out', read_file_bytes('in'));\n`,
        'matlab'
      );
      expect(termsOf(meta).has('file-bytes')).toBe(bound);
    }
  });

  it('only treats an adjacent Bash library import as a file binding', () => {
    for (const [prefix, bound] of [
      ['source "$(dirname "$0")/common_library.sh"\n', true],
      ['source "./common_library.sh"\n', false],
      ['source \'$(dirname "$0")/common_library.sh\'\n', false],
      ['', false],
    ]) {
      const meta = translator.toMeta(
        `${prefix}read_file_bytes input\n`,
        'bash'
      );
      expect(termsOf(meta).has('file-bytes')).toBe(bound);
    }
  });

  for (const target of [
    'c',
    'objc',
    'bash',
    'matlab',
    'gml',
    'zig',
    'swift@1',
  ]) {
    it(`round-trips file lengths, mutations and byte writes in ${target}`, () => {
      for (const body of [
        'writeFileBytes("out", readFileBytes("in"));',
        'const bytes = readFileBytes("in");\nconsole.log(bytes.length);\nbytes[0] = 255;\nwriteFileBytes("out", bytes);',
        'const bytes = [0, 128, 255];\nwriteFileBytes("out", bytes);',
        'writeFileBytes("out", [0, 128, 255]);',
        'writeFileBytes("out", []);',
        'const bytes = [];\nwriteFileBytes("out", bytes);',
        'const bytes = readFileBytes("in");\nconst saved = bytes;\nwriteFileBytes("out", saved);',
      ]) {
        const source = `import { readFileBytes, writeFileBytes } from "./common-library.mjs";\n${body}`;
        const meta = translator.toMeta(source, 'javascript');
        const output = translator.fromMeta(meta, target, {
          from: 'javascript',
        });
        const back = translator.toMeta(output, target);
        expect(meaningDifference(meta, back)).toBe(undefined);
      }
    });
  }
});

function readStdin(source, input) {
  const evaluate = process.versions.deno
    ? ['eval']
    : ['--input-type=module', '-e'];
  const result = spawnSync(process.execPath, [...evaluate, source], {
    input,
    encoding: 'utf8',
  });
  expect(result.status).toBe(0);
  return JSON.parse(result.stdout);
}

it('propagates Lean output effects through value-returning calls', () => {
  for (const output of ['console.log(n)', 'console.error("hello")']) {
    const source = `function report(n) { ${output}; return n; }
function outer(n) { return report(n); }
console.log(outer(2));`;
    const meta = translator.toMeta(source, 'javascript');
    const lean = translator.fromMeta(meta, 'lean', { from: 'javascript' });
    expect(lean).toContain('def report (n : Int) : IO Int := do');
    expect(lean).toContain('def outer (n : Int) : IO Int := do');
    expect(lean).toContain('return (← report n)');
    expect(lean).toContain('IO.println (← outer 2)');
    expect(meaningDifference(meta, translator.toMeta(lean, 'lean'))).toBe(
      undefined
    );
  }
});

describe('program input and output', () => {
  for (const target of ['lean', 'rocq', 'fortran', 'pascal', 'ada']) {
    it(`round-trips byte copies and Unicode indexing in ${target}`, () => {
      for (const source of [
        readFileSync('examples/programs/library/copy-file-bytes.js', 'utf8'),
        'import { readFileBytes, writeFileBytes } from "./common-library.mjs";\nwriteFileBytes("out", readFileBytes("in"));',
        readFileSync('examples/programs/palindrome-detection.js', 'utf8'),
      ]) {
        const meta = translator.toMeta(source, 'javascript');
        const output = translator.fromMeta(meta, target, {
          from: 'javascript',
        });
        expect(meaningDifference(meta, translator.toMeta(output, target))).toBe(
          undefined
        );
      }
    });
  }
  it('round-trips the I/O concepts through controlled natural language', () => {
    for (const task of ioFixtures.keys()) {
      const source = readFileSync(`examples/programs/${task}.js`, 'utf8');
      const meta = translator.toMeta(source, 'javascript');
      for (const language of ['english', 'japanese', 'spanish']) {
        const text = translator.fromMeta(meta, language, {
          from: 'javascript',
        });
        expect([
          task,
          language,
          meaningDifference(meta, translator.toMeta(text, language)),
        ]).toEqual([task, language, undefined]);
      }
    }
  });

  it('recovers host I/O from every machine dialect', () => {
    const sources = [...ioFixtures.keys(), 'repeat-a-string'].map((task) => [
      task,
      readFileSync(`examples/programs/${task}.js`, 'utf8'),
    ]);
    sources.push([
      'rocq-io-flow',
      readFileSync('experiments/rocq-io-flow.js', 'utf8'),
    ]);
    for (const target of [
      'wat',
      'nasm',
      'gas',
      'arm64',
      'llvm',
      'cil',
      'jvm',
    ]) {
      for (const [task, source] of sources) {
        const meta = translator.toMeta(source, 'javascript');
        const output = translator.fromMeta(meta, target, {
          from: 'javascript',
        });
        const lifted = translator.toMeta(output, target);
        expect([target, task, meaningDifference(meta, lifted)]).toEqual([
          target,
          task,
          undefined,
        ]);
      }
    }
  });

  it('recognizes I/O only through its library binding', () => {
    const local = translator.toMeta(
      'function readLine() { return "custom"; }\nconsole.log(readLine());',
      'javascript'
    );
    expect(termsOf(local).has('standard-input')).toBe(false);
    const source =
      'import { readLine } from "./common-library.mjs";\nfunction message() { return readLine(); }\nconsole.log(message());';
    const meta = translator.toMeta(source, 'javascript');
    expect(termsOf(meta).has('standard-input')).toBe(true);
    expect(
      translator
        .unsupportedConcepts(source, 'javascript', 'sql')
        .find(({ concept }) => concept === 'standard-input').reason
    ).toContain('"readLine"');
    const lean = translator.fromMeta(meta, 'lean', { from: 'javascript' });
    expect(lean).toContain(': IO String := do');
    expect(meaningDifference(meta, translator.toMeta(lean, 'lean'))).toBe(
      undefined
    );
    const rocq = translator.fromMeta(meta, 'rocq', { from: 'javascript' });
    expect(rocq).toContain(': Action (string) (string)');
    expect(meaningDifference(meta, translator.toMeta(rocq, 'rocq'))).toBe(
      undefined
    );
  });

  it('round-trips native Rocq actions across branches, loops and calls', () => {
    for (const file of ['lean-io-short-circuit.js', 'rocq-io-flow.js']) {
      const source = readFileSync(`experiments/${file}`, 'utf8');
      const meta = translator.toMeta(source, 'javascript');
      const rocq = translator.fromMeta(meta, 'rocq', { from: 'javascript' });
      expect(rocq).toContain('Extraction "extracted.ml" main.');
      expect(meaningDifference(meta, translator.toMeta(rocq, 'rocq'))).toBe(
        undefined
      );
    }
  });

  it('keeps the right side of Lean boolean operators conditional', () => {
    const source = readFileSync('experiments/lean-io-short-circuit.js', 'utf8');
    const meta = translator.toMeta(source, 'javascript');
    const lean = translator.fromMeta(meta, 'lean', { from: 'javascript' });
    expect(lean).toContain('_root_.andM (do return (shouldRead : Bool))');
    expect(lean).toContain('_root_.orM (do return (!shouldRead : Bool))');
    expect(meaningDifference(meta, translator.toMeta(lean, 'lean'))).toBe(
      undefined
    );
  });

  for (const [extension, binding] of [
    ['mjs', '* as io'],
    ['cjs', 'io'],
  ]) {
    itNative(
      `shares stdin across line, byte and character reads in ${extension}`,
      () => {
        const values = readStdin(
          `import ${binding} from "./common-library/common-library.${extension}";
        console.log(JSON.stringify([io.readLine(), io.readByte(), io.readByte(),
          io.readCharacter(), io.readByte()]));`,
          Uint8Array.of(65, 10, 0, 255, 195, 169)
        );
        expect(values).toEqual(['A', 0, 255, 'é', -1]);
      }
    );
  }

  itNative(
    'retains unread stdin, including empty lines, a bare CR and EOF',
    () => {
      const lines = readStdin(
        'import { readLine } from "./common-library/common-library.mjs"; console.log(JSON.stringify(Array.from({ length: 5 }, readLine)));',
        '\r\ncafé\nfirst\rsecond\rlast\r'
      );
      expect(lines).toEqual(['', 'café', 'first\rsecond\rlast\r', '', '']);
    }
  );
});

it('materializes SQLite BLOB snapshots and preserves a file status fragment', () => {
  const source = `import { readFileBytes, writeFileBytes } from "./common-library.mjs";
const path = "in'put";
let fileData = readFileBytes(path);
const copy = fileData;
writeFileBytes(path, readFileBytes("other"));
process.stdout.write(String(0));
fileData = readFileBytes(path);
writeFileBytes("old", copy);
console.log(42);
writeFileBytes("new", fileData);`;
  const meta = translator.toMeta(source, 'javascript');
  const sql = translator.translate(source, 'javascript', 'sql');
  expect(sql).toContain("'in''put'");
  expect(sql).toContain('UPDATE v_file_data SET value = readfile(');
  expect(meaningDifference(meta, translator.toMeta(sql, 'sql'))).toBe(
    undefined
  );
  for (const invalid of [
    `SELECT 1;\n${sql}`,
    `.output stderr\n${sql}`,
    sql.replace('BLOB NOT NULL', 'BLOB'),
    sql.replace('BLOB', 'TEXT'),
    sql.replace('UPDATE v_file_data', 'UPDATE v_missing'),
    sql.replace('INSERT INTO v_copy', 'INSERT INTO v_file_data'),
    sql.replace('readfile(', 'length('),
    sql.replace('SELECT 0;', "SELECT '0';"),
    sql.replace('.separator "|" ""', '.separator "|" "x"'),
    sql.replace('.separator "|" "\\n"', '.output stdout'),
  ]) {
    expect(() => translator.toMeta(invalid, 'sql')).toThrow();
  }
});
