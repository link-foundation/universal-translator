// Standalone input solutions. Only the syntax table and Unicode primitives
// are shared. No translator, generated translation or meta tree is used.
import { readFile, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import operations from '../../data/runtime/runtime-operations.json' with { type: 'json' };
import builders from '../../data/runtime/text-building.json' with { type: 'json' };
import { inputMachines } from './input-machines.mjs';
import { inputSqlite } from './input-sqlite.mjs';
import { inputProvers } from './input-provers.mjs';
import { languages, aliases } from './integer-fixtures.mjs';

const python2 = {
  term: '',
  level: 0,
  print: 'print %s',
  while: 'while %s:',
  if: 'if %s:',
  close: '',
};
const cPrelude = (header) =>
  `${header}\n#include <stdarg.h>\n\n${builders.c.replaceAll('$TEXT$', 'ut_text').trimEnd()}`;
const bindings = {
  zig: [
    'const std = @import("std");\nconst common_library = @import("common_library.zig");',
    'common_library.readLine',
    'const %s',
    'var %s: i64',
  ],
  gml: [
    `// Universal Translator I/O operation: ut_read_line\n${operations.gml.ReadLine.replaceAll(
      '@NAME@',
      'ut_read_line'
    )}`,
    'ut_read_line',
    'var %s',
    'var %s',
  ],
  matlab: [
    "1;\nsource(fullfile(fileparts(mfilename('fullpath')), 'common_library.m'));",
    'read_line',
    '%s',
    '%s',
    '%',
  ],
  r: [
    'source(Sys.getenv("UT_R_COMMON_LIBRARY", "common_library.R"))',
    'read_line',
    '%s',
    '%s',
    '#',
  ],
  ada: [
    'with Common_Library;\nwith Ada.Text_IO; use Ada.Text_IO;\nwith Ada.Strings.UTF_Encoding.Wide_Wide_Strings;\n\nprocedure Main is',
    'Common_Library.Read_Line',
    '%s : constant String',
    '%s : Long_Long_Integer;',
    '--',
  ],
  c: [
    cPrelude('#include "common_library.h"'),
    'read_line',
    'const char * %s',
    'int %s',
  ],
  objc: [
    cPrelude('#import "CommonLibrary.h"'),
    'readLine',
    'const char * %s',
    'int %s',
  ],
  fortran: [
    'program search\n    use common_library\n    implicit none',
    'read_line',
    'character(len=:), allocatable :: %s',
    'integer(8) :: %s',
    '!',
  ],
  pascal: [
    'program Search;\n{$codepage utf8}\nuses CommonLibrary;',
    'ReadLine',
    '%s: UTF8String;',
    '%s: Int64;',
  ],
  'javascript@es5': [
    "var utCommon = require('./common-library.cjs');",
    'utCommon.readLine',
    'var %s',
    'var %s',
  ],
  'python@2': [
    'from common_library import read_line',
    'read_line',
    '%s',
    '%s',
    '#',
  ],
  typescript: [
    "import { readLine } from './common-library.ts';",
    'readLine',
    'const %s',
    'let %s',
  ],
  rust: [
    'mod common_library;\nuse common_library::read_line;',
    'read_line',
    'let %s',
    'let mut %s: i64',
  ],
  lua: [
    'local common_library = require("common_library")',
    'common_library.read_line',
    'local %s',
    'local %s',
    '--',
  ],
  php: [
    "<?php\nrequire_once __DIR__ . '/common_library.php';",
    'utReadLine',
    '%s',
    '%s',
  ],
  cpp: [
    '#include "common_library.hpp"\n#include <iostream>\n#include <string>',
    'read_line',
    'std::string %s',
    'int %s',
  ],
  csharp: [
    'using System;\n\nclass Program {',
    'global::UniversalTranslator.CommonLibrary.StandardInput.ReadLine',
    'string %s',
    'int %s',
  ],
  java: ['class Main {', 'CommonLibrary.readLine', 'String %s', 'int %s'],
  go: [
    'package main\n\nimport "fmt"',
    'utReadLine',
    'var %s string',
    'var %s int',
  ],
  kotlin: ['', 'utReadLine', 'val %s', 'var %s: Int'],
  swift: ['', 'utReadLine', 'let %s', 'var %s'],
  perl: [
    'use strict;\nuse warnings;\nrequire "common_library.pl";',
    'read_line',
    'my %s',
    'my %s',
    '#',
  ],
  dart: ["import 'common_library.dart';", 'readLine', 'String %s', 'int %s'],
  scala: [
    'object Main {',
    'CommonLibrary.readLine',
    'val %s: String',
    'var %s: Long',
  ],
  julia: ['include("common_library.jl")', 'read_line', '%s', '%s', '#'],
  groovy: ['', 'CommonLibrary.readLine', 'String %s', 'long %s'],
  nim: ['import common_library', 'readLine', 'let %s', 'var %s: int', '#'],
  d: [
    'import std.stdio;\nimport common_library;',
    'readLine',
    'string %s',
    'long %s',
  ],
  vb: [
    'Module Program',
    'CommonLibrary.ReadLine',
    'Dim %s As String',
    'Dim %s As Long',
    "'",
  ],
};

function library(target, id, comment, indent) {
  // Input tables override individual operations. GameMaker only replaces
  // ReadLine, so its scalar helpers still come from the base runtime.
  const runtime = id === 'objc' ? 'c' : id;
  const methods = {
    ...(operations[target] ?? operations[runtime.split('@')[0]]),
    ...operations[`${runtime}-input`],
  };
  return Object.entries({
    TextLength: 'ut_scalar_length',
    TextItem: 'ut_scalar_at',
    TextCompare: 'ut_scalar_compare',
  })
    .map(([key, name]) => {
      const definition = methods[key]
        .replaceAll('@NAME@', name)
        .replaceAll('@TEXT@', 'ut_text');
      const full = `${comment} Universal Translator Unicode scalar operation: ${name}\n${definition}`;
      return full
        .split('\n')
        .map((line) => (line ? indent + line : ''))
        .join('\n');
    })
    .join('\n\n');
}

const wide = {
  c: 'long long %s',
  objc: 'long long %s',
  cpp: 'long long %s',
  csharp: 'long %s',
  java: 'long %s',
  kotlin: 'var %s: Long',
};
const headers = {
  zig: 'pub fn main() void {\n    defer common_library.releaseInput();',
  ada: 'begin',
  c: 'int main(void) {',
  objc: 'int main(void) {',
  pascal: 'var',
  cpp: 'int main() {',
  csharp: '    static void Main() {',
  java: '    public static void main(String[] args) {',
  go: 'func main() {',
  kotlin: 'fun main() {',
  rust: 'fn main() {',
  dart: 'void main() {',
  d: 'void main() {',
  scala: '    def main(args: Array[String]): Unit = {',
  vb: '    Sub Main()',
  julia: 'function main()',
};

function writer(target) {
  const id =
    target === 'swift@1'
      ? 'swift'
      : bindings[target]
        ? target
        : (aliases[target] ?? target);
  const [imports, read, text, integer, comment = '//'] = bindings[id];
  const syntax = id === 'python@2' ? python2 : languages[id];
  const fortran = id === 'fortran';
  const ada = id === 'ada';
  const pascal = id === 'pascal';
  const level = syntax.level ?? Number(fortran || Boolean(headers[id]));
  const definitions = library(
    target,
    id,
    comment,
    level === 2 || fortran || ada ? '    ' : ''
  );
  const declarations = [];
  const lines = [imports, !fortran && definitions, headers[id]]
    .filter(Boolean)
    .join('\n\n')
    .split('\n');
  const start = lines.length;
  const name = (key) => (syntax.prefix ?? '') + key;
  let depth = level;
  const line = (value) => {
    if (value) {
      lines.push(
        '    '.repeat(depth) +
          (pascal || id === 'matlab' ? value.replaceAll('"', "'") : value)
      );
    }
  };
  const set = (key, expr, type = '%s') => {
    if ((fortran || pascal || ada) && type !== '%s') {
      declarations.push(`    ${type.replace('%s', name(key))}`);
      type = '%s';
    }
    line(
      `${type.replace('%s', name(key))} ${syntax.assign ?? '='} ${expr}${syntax.term ?? ';'}`
    );
  };
  const begin = (kind, condition) => {
    line((syntax[kind] ?? `${kind} (%s) {`).replace('%s', condition));
    depth++;
  };
  const close = (kind) => {
    depth--;
    line(syntax[kind] ?? syntax.close ?? '}');
  };
  const print = (value) => {
    if (target === 'swift@1') {
      return line(`println("${value}")`);
    }
    if (id === 'zig') {
      return line(`common_library.printLine("${value}");`);
    }
    if (id === 'matlab') {
      return line(`fprintf('${value}\\n');`);
    }
    if (ada) {
      return line(`Put_Line ("${value}");`);
    }
    if (['c', 'objc'].includes(id)) {
      return line(`printf("${value}\\n");`);
    }
    return line(
      fortran
        ? `print '(a)', '${value}'`
        : id === 'perl'
          ? `print("${value}\\n");`
          : syntax.print.replace('%s', `"${value}"`)
    );
  };
  const finish = () => {
    assert.equal(depth, level);
    if (declarations.length) {
      lines.splice(
        ada ? start - 1 : start,
        0,
        ...declarations,
        pascal ? 'begin' : ''
      );
    }
    if (fortran) {
      lines.push('', 'contains', '', definitions, syntax.tail);
    } else if (headers[id]) {
      lines.push(id === 'julia' ? 'end\n\nmain()' : syntax.tail);
    }
    return `${lines.join('\n')}\n`;
  };
  const scalar = (text, index) =>
    `ut_scalar_at(${id === 'rust' ? '&' : ''}${text}, ${fortran && index === '0' ? '0_8' : index})`;
  const length = (key) =>
    `ut_scalar_length(${id === 'rust' ? '&' : ''}${name(key)})`;
  const compare = (a, b) =>
    id === 'rust'
      ? `ut_scalar_compare(&${a}, &${b})`
      : `ut_scalar_compare(${a}, ${b})`;
  return {
    name,
    set,
    print,
    finish,
    scalar,
    length,
    compare,
    input: (key) =>
      ada
        ? declarations.push(`    ${text.replace('%s', name(key))} := ${read};`)
        : set(key, `${read}()`, text),
    number: (key, value, big = false) =>
      set(key, value, big ? (wide[id] ?? integer) : integer),
    equal: syntax.equal ?? '==',
    different: syntax.different ?? '!=',
    test: (condition) => begin('if', condition),
    loop: (condition) => begin('while', condition),
    endTest: () => close('endIf'),
    endLoop: () => close('endWhile'),
  };
}

// Move inward from both ends. Accumulate all mismatches so the result
// does not rely on early returns or the empty-string edge case.
function palindrome(target) {
  const w = writer(target);
  const { name: n } = w;
  w.input('phrase');
  w.number('low', '0');
  w.number('high', `${w.length('phrase')} - 1`);
  w.number('mismatches', '0');
  w.loop(`${n('low')} < ${n('high')}`);
  const at = (key) => w.scalar(n('phrase'), n(key));
  w.test(`${w.compare(at('low'), at('high'))} ${w.different} 0`);
  w.set('mismatches', `${n('mismatches')} + 1`);
  w.endTest();
  w.set('high', `${n('high')} - 1`);
  w.set('low', `${n('low')} + 1`);
  w.endLoop();
  w.test(`${n('mismatches')} > 0`);
  w.print('no');
  w.endTest();
  w.test(`${n('mismatches')} ${w.equal} 0`);
  w.print('yes');
  w.endTest();
  return w.finish();
}

// Accumulate the magnitude from right to left in decimal place order.
// Prefix signs do not match a digit, so they never advance the multiplier.
function magnitude(w, key) {
  const { name: n } = w;
  const row = `row${key}`,
    column = `column${key}`,
    place = `place${key}`,
    digit = `digit${key}`;
  w.input(row);
  w.number(key, '0', true);
  w.number(place, '1', true);
  w.number(column, w.length(row));
  w.number(digit, '0');
  w.loop(`${n(column)} > 0`);
  w.set(column, `${n(column)} - 1`);
  w.set(digit, '0');
  w.loop(`${n(digit)} < 10`);
  const character = w.scalar(n(row), n(column));
  const numeral = w.scalar('"0123456789"', n(digit));
  w.test(`${w.compare(character, numeral)} ${w.equal} 0`);
  w.set(key, `${n(key)} + ${n(place)} * ${n(digit)}`);
  w.set(place, `${n(place)} * 10`);
  w.endTest();
  w.set(digit, `${n(digit)} + 1`);
  w.endLoop();
  w.endLoop();
  w.test(`${w.compare(w.scalar(n(row), '0'), '"-"')} ${w.equal} 0`);
  w.set(key, `0 - ${n(key)}`);
  w.endTest();
}

function comparison(target) {
  const w = writer(target);
  magnitude(w, 'alpha');
  magnitude(w, 'beta');
  for (const [sign, answer] of [
    [w.equal, 'equal'],
    ['>', 'greater'],
    ['<', 'less'],
  ]) {
    w.test(`${w.name('alpha')} ${sign} ${w.name('beta')}`);
    w.print(answer);
    w.endTest();
  }
  return w.finish();
}

// Keep each character in a variable before the next command replaces REPLY.
function bashInput(page) {
  const prelude = `#!/usr/bin/env bash
source "$(dirname "$0")/common_library.sh"

${library('bash', 'bash', '#', '')}

`;
  if (page === 1541) {
    return `${prelude}read_line
phrase=$REPLY
low=0
high=$(ut_scalar_length "$phrase")
high=$((high - 1))
mismatches=0
while (( low < high )); do
    ut_scalar_at "$phrase" "$low"
    first=$REPLY
    ut_scalar_at "$phrase" "$high"
    last=$REPLY
    ut_scalar_compare "$first" "$last"
    if (( REPLY != 0 )); then
        mismatches=$((mismatches + 1))
    fi
    low=$((low + 1))
    high=$((high - 1))
done
if (( mismatches == 0 )); then
    echo 'yes'
else
    echo 'no'
fi
`;
  }
  return `${prelude}magnitude() {
    local row=$1
    local result=0
    local place=1
    local column=$(ut_scalar_length "$row")
    while (( column > 0 )); do
        column=$((column - 1))
        ut_scalar_at "$row" "$column"
        local character=$REPLY
        local digit=0
        while (( digit < 10 )); do
            ut_scalar_at '0123456789' "$digit"
            local numeral=$REPLY
            ut_scalar_compare "$character" "$numeral"
            if (( REPLY == 0 )); then
                result=$((result + place * digit))
                place=$((place * 10))
            fi
            digit=$((digit + 1))
        done
    done
    ut_scalar_at "$row" 0
    local sign=$REPLY
    ut_scalar_compare "$sign" '-'
    if (( REPLY == 0 )); then
        result=$((0 - result))
    fi
    REPLY=$result; return
}

read_line
magnitude "$REPLY"
alpha=$REPLY
read_line
magnitude "$REPLY"
beta=$REPLY
if (( alpha == beta )); then
    echo 'equal'
fi
if (( alpha > beta )); then
    echo 'greater'
fi
if (( alpha < beta )); then
    echo 'less'
fi
`;
}

for (const [pageid, revision, render] of [
  [469, 418199, comparison],
  [1541, 420273, palindrome],
]) {
  const path = new URL(
    `../../examples/rosetta/${pageid}.json`,
    import.meta.url
  );
  const task = JSON.parse(await readFile(path));
  assert.equal(task.revision, revision);
  const targets = [
    ...Object.keys(bindings),
    'swift@1',
    ...Object.keys(aliases).filter((t) => !bindings[t]),
  ].filter((t) => !(pageid === 469 && ['typescript', 'rust'].includes(t)));
  const specialized = {
    ...inputMachines(pageid),
    ...inputProvers(pageid),
    bash: bashInput(pageid),
    sql: inputSqlite(pageid),
  };
  targets.push(...Object.keys(specialized));
  for (const target of targets) {
    const code =
      aliases[target] === 'python' && !bindings[target]
        ? task.sources.python
        : (specialized[target] ?? render(target));
    if (process.argv.includes('--check')) {
      assert.equal(task.sources[target], code, target);
    } else {
      task.sources[target] = code;
    }
  }
  if (!process.argv.includes('--check')) {
    await writeFile(path, `${JSON.stringify(task, null, 2)}\n`);
  }
  console.log('Checked', targets.length, 'input programs for', pageid);
}
