#!/usr/bin/env node
// Independent solution to Repeat a string. Each loop consumes a remaining
// count and prepends another fragment. The same three variables are reused
// for the second input, so it must start with an empty buffer.
import { repetitionMachines } from './repeat-machines.mjs';
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { languages, aliases } from './integer-fixtures.mjs';

const file = new URL('../../examples/rosetta/2710.json', import.meta.url);
const task = JSON.parse(await readFile(file));
assert.equal(task.revision, 418530);
const inputs = [
  ['ha', 5],
  ['*', 3],
];
assert.equal(
  task.runs[0].stdout,
  inputs.map(([word, count]) => `${word.repeat(count)}\n`).join('')
);

async function library(extension, marker) {
  const name = `../../examples/programs/translated/repeat-a-string/repeat-a-string.${extension}`;
  const source = await readFile(new URL(name, import.meta.url), 'utf8');
  assert.ok(source.includes(marker));
  return source.slice(0, source.indexOf(marker));
}
const c = {
  head: `${await library('c', '/* Repeat a text')}int main(void) {`,
  string: 'const char * %s = "";',
  join: 'ut_text("%s%s", part, buffer)',
  print: 'printf("%s\\n", buffer);',
};
const dollar = '"${part}${buffer}"';
const prepend = 'part + buffer';
const texts = {
  c,
  objc: c,
  cpp: {
    head: `#include <string>\n${languages.cpp.head}`,
    string: 'std::string %s = "";',
    join: prepend,
  },
  csharp: { string: 'string %s = "";', join: prepend },
  kotlin: { string: 'var %s: String = ""', join: dollar },
  groovy: { string: 'String %s = ""', join: dollar },
  swift: { string: 'var %s = ""', join: '"\\(part)\\(buffer)"' },
  dart: { string: 'String %s = "";', join: dollar },
  scala: { string: 'var %s: String = ""', join: prepend },
  nim: {
    head: 'import std/strformat',
    level: 0,
    string: 'var %s = ""',
    join: 'fmt"{part}{buffer}"',
  },
  d: {
    head: 'import std.stdio;\nimport std.conv;\n\nvoid main() {',
    string: 'string %s = "";',
    join: 'text(part, buffer)',
  },
  go: {
    string: 'var %s string = ""',
    join: 'fmt.Sprintf("%s%s", part, buffer)',
  },
  gml: { string: 'var %s = "";', join: '$"{part}{buffer}"' },
  'javascript@es5': { string: 'var %s = "";', join: prepend },
  typescript: { string: 'let %s: string = "";', join: '`${part}${buffer}`' },
  php: { join: '$part . $buffer' },
  perl: { string: 'my %s = "";', join: '$part . $buffer' },
  lua: { string: 'local %s = ""', join: 'part .. buffer' },
  r: { join: 'paste0(part, buffer)' },
  ruby: { join: '"#{part}#{buffer}"' },
  julia: { join: '"$(part)$(buffer)"' },
  pascal: {
    string: '%s: AnsiString;',
    join: 'System.Concat(part, buffer)',
    quote: "'",
  },
  fortran: {
    string: 'character(len=:), allocatable :: %s',
    join: '(part // buffer)',
    print: "print '(*(g0))', buffer",
    quote: "'",
  },
  matlab: {
    join: "sprintf('%s%s', part, buffer)",
    print: "fprintf('%s\\n', buffer);",
    quote: "'",
  },
  ada: {
    head: 'with Ada.Text_IO; use Ada.Text_IO;\nwith Ada.Strings.Unbounded; use Ada.Strings.Unbounded;\n\nprocedure Main is',
    string: '%s : Unbounded_String;',
    join: '(part & buffer)',
    print: 'Put_Line (Ada.Strings.Unbounded.To_String (buffer));',
  },
  vb: { string: 'Dim %s As String = ""', join: '$"{part}{buffer}"' },
  bash: { join: '"$part$buffer"', quote: "'", print: 'echo "$buffer"' },
  lean: { string: 'let mut %s : String := ""', join: 's!"{part}{buffer}"' },
  rust: {
    string: 'let mut %s = String::new();',
    join: 'format!("{}{}", part, buffer)',
  },
  zig: {
    head:
      (await library('zig', '// Repeat a text')) +
      languages.zig.head
        .slice(languages.zig.head.indexOf('pub fn'))
        .replace(
          'var buffer:',
          'defer utText_arena.deinit();\n    var storage:'
        )
        .replace('&buffer', '&storage')
        .replace('const out =', 'out ='),
    string: 'var %s: []const u8 = "";',
    join: 'utText("{s}{s}", .{part, buffer})',
    print: 'out.print("{s}\\n", .{buffer}) catch {};',
  },
  java: { string: 'String %s = "";', join: prepend },
  python: {
    while: 'while %s:',
    term: '',
    close: '',
    print: 'print(buffer)',
    join: prepend,
  },
};

function setValue(syntax, id, name, value) {
  if (id === 'bash') {
    return `${name}=${name === 'amount' ? `$((${value}))` : value}`;
  }
  return `${syntax.prefix ?? ''}${name} ${syntax.assign ?? '='} ${value}${syntax.term ?? ';'}`;
}
function literal(id, quote, value) {
  if (id === 'ada') {
    return `Ada.Strings.Unbounded.To_Unbounded_String ("${value}")`;
  }
  if (id === 'rust') {
    return value ? `String::from("${value}")` : 'String::new()';
  }
  return quote + value + quote;
}

function output(target, id, syntax) {
  if (target === 'swift@1') {
    return 'println(buffer)';
  }
  return (
    texts[id].print ??
    syntax.print.replace('%s', `${syntax.prefix ?? ''}buffer`)
  );
}

function source(target) {
  const id = aliases[target] ?? (target === 'swift@1' ? 'swift' : target);
  const syntax = { ...languages[id], ...texts[id] };
  const lines = syntax.head ? [syntax.head] : [];
  const variable = (key) => (syntax.prefix ?? '') + key;
  function add(line, indent = 0) {
    if (line) {
      lines.push(
        '    '.repeat((syntax.level ?? Number(Boolean(syntax.head))) + indent) +
          line
      );
    }
  }
  for (const key of ['part', 'buffer', 'amount']) {
    const declare = key === 'amount' ? syntax.declare : syntax.string;
    add(declare?.replace('%s', variable(key)));
  }
  if (syntax.begin) {
    lines.push(syntax.begin);
  }
  const amount = variable('amount');
  const end = syntax.endWhile ?? syntax.close ?? '}';
  const loop = (syntax.while ?? 'while (%s) {').replace('%s', `${amount} > 0`);
  for (const [word, count] of inputs) {
    for (const [key, value] of [
      ['part', word],
      ['buffer', ''],
    ]) {
      add(setValue(syntax, id, key, literal(id, syntax.quote ?? '"', value)));
    }
    add(setValue(syntax, id, 'amount', count));
    add(loop);
    add(setValue(syntax, id, 'buffer', syntax.join), 1);
    add(setValue(syntax, id, 'amount', `${amount} - 1`), 1);
    add(end);
    add(output(target, id, syntax));
  }
  if (syntax.tail) {
    lines.push(syntax.tail);
  }
  return [...lines, ''].join('\n');
}

const check = process.argv.includes('--check');
const all = repetitionMachines(inputs);
for (const id of [...Object.keys(texts), ...Object.keys(aliases), 'swift@1']) {
  if (id !== 'python' && id !== 'java') {
    all[id] = source(id);
  }
}
for (const [id, program] of Object.entries(all)) {
  if (check) {
    assert.equal(task.sources[id], program, id);
  } else {
    task.sources[id] = program;
  }
}
if (!check) {
  await writeFile(file, `${JSON.stringify(task, null, 2)}\n`);
}
