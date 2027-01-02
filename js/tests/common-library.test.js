import { itNative } from './translation-only.js';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  appendFile,
  readFile,
  writeFile,
} from '../../common-library/common-library.mjs';
import { describe, expect, it } from 'test-anywhere';

import {
  commonLibraryAccess,
  createTranslator,
  translate,
} from '../../js/src/index.js';
import { runCli } from '../../bin/universal-translator.js';

const programs = [
  'hello-world',
  'factorial',
  'fizz-buzz',
  'greatest-common-divisor',
  'sum-of-squares',
];
const read = (name) => readFileSync(`examples/programs/${name}.js`, 'utf8');
const translator = createTranslator();

describe('common library route', () => {
  itNative('keeps Python byte I/O usable without pathlib', () => {
    const source = `import os
import sys
import tempfile
sys.modules["pathlib"] = None
from common_library import read_file_bytes, write_file_bytes
with tempfile.TemporaryDirectory() as directory:
    path = os.path.join(directory, "data")
    write_file_bytes(path, [0, 128, 255])
    print(read_file_bytes(path))`;
    expect(
      execFileSync('python3', ['-B', '-c', source], {
        cwd: 'common-library',
        encoding: 'utf8',
      })
    ).toBe('[0, 128, 255]\n');
  });

  it('replaces prints with library calls and imports the library', () => {
    const python = translate(read('sum-of-squares'), 'javascript', 'python', {
      commonLibrary: true,
    });
    expect(python).toContain(
      'from common_library import write_text, write_integer, end_line'
    );
    expect(python).toContain('write_integer(limit)');
    const csharp = translate(read('hello-world'), 'javascript', 'csharp', {
      commonLibrary: true,
    });
    expect(csharp).toContain('CommonLibrary.PrintLine("Hello World!");');
  });

  it('accepts both Kotlin integer widths in the common library', () => {
    const kotlin = translate(
      read('hailstone-sequence'),
      'javascript',
      'kotlin',
      {
        commonLibrary: true,
      }
    );
    expect(kotlin).toContain('fun hailstoneSteps(number: Long): Long');
    expect(kotlin).toContain('writeInteger(hailstoneSteps(number))');
    const library = readFileSync('common-library/CommonLibrary.kt', 'utf8');
    for (const type of ['Int', 'Long']) {
      expect(library).toContain(`fun writeInteger(integer: ${type})`);
    }
  });

  it('keeps the Zig standard library for arrays without prints', () => {
    const zig = translate(read('sieve-of-eratosthenes'), 'javascript', 'zig', {
      commonLibrary: true,
    });
    expect(zig).toContain('const std = @import("std");');
    expect(zig).toContain('std.heap.page_allocator');
    expect(zig).not.toContain('var out: *std.Io.Writer');
  });

  it('refuses what the library cannot write, even in the source language', () => {
    const reason =
      'The common library writes a text or an integer; it has no write for a real';
    const source = read('temperature-conversion');
    for (const target of ['javascript', 'python']) {
      expect(
        translator.unsupportedConcepts(source, 'javascript', target, {
          commonLibrary: true,
        })
      ).toEqual([{ concept: 'real-printing', reason }]);
      expect(() =>
        translate(source, 'javascript', target, { commonLibrary: true })
      ).toThrow(`${target} does not support real-printing: ${reason}`);
    }
    expect(
      translator.unsupportedConcepts(source, 'javascript', 'python')
    ).toEqual([]);
    expect(
      translator.unsupportedConcepts(
        read('repeat-a-string'),
        'javascript',
        'python',
        {
          commonLibrary: true,
        }
      )
    ).toEqual([]);
  });

  it('reads library calls back as the same program in every language', () => {
    for (const name of programs) {
      for (const language of Object.keys(commonLibraryAccess)) {
        const plain = translate(read(name), 'javascript', language);
        const viaLibrary = translate(read(name), 'javascript', language, {
          commonLibrary: true,
        });
        expect(translate(viaLibrary, language, 'javascript')).toBe(
          translate(plain, language, 'javascript')
        );
      }
    }
  });

  it('has an implementation for every language', () => {
    expect(Object.keys(commonLibraryAccess)).toEqual(
      createTranslator()
        .languages()
        .filter(({ machine, query, scalar }) => !machine && !query && !scalar)
        .map(({ id }) => id)
    );
  });

  it('is rejected for machine targets', () => {
    expect(() =>
      translate(read('hello-world'), 'javascript', 'nasm', {
        commonLibrary: true,
      })
    ).toThrow('Machine targets have no common library');
  });

  it('is available from the command line', () => {
    let output = '';
    const code = runCli(
      ['translate', 'javascript', 'ruby', '-', '--common-library'],
      { read: () => 'console.log("Hi");\n', write: (text) => (output += text) }
    );
    expect(code).toBe(0);
    expect(output).toContain('require_relative "common_library"');
    expect(output).toContain('print_line("Hi")');
  });
});

it('creates an empty file on append and adds UTF-8 bytes without separators', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ut-append-'));
  try {
    const path = join(dir, 'records');
    appendFile(path, '');
    expect(readFile(path)).toBe('');
    appendFile(path, 'α\0');
    appendFile(path, '🍏\r\n');
    expect(readFile(path)).toBe('α\0🍏\r\n');
    writeFile(path, 'replacement');
    appendFile(path, '!');
    expect(readFile(path)).toBe('replacement!');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
