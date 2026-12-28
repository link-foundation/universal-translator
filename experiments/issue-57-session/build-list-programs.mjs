#!/usr/bin/env node
// Independent fixtures for integer lists. The references for the two
// classifications call a function for each argument. Here a loop prints
// the result directly, rejecting non-leap years and odd numbers first.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { languages, aliases } from './integer-fixtures.mjs';
import { listMachines } from './list-machines.mjs';

const cases = [
  [1173, 420035, [7, -4, 7, 0]],
  [
    5330,
    420268,
    [1582, 1600, 1700, 1900, 1996, 1999, 2000, 2004, 2024, 2100, 2400],
  ],
  [8088, 420419, [-2147483648, -31, -30, -1, 0, 1, 2, 37, 46, 2147483647]],
];

// Declaration, iteration, optional element access and closing delimiter.
// Only fill profiles without an existing handwritten solution.
const loops = {
  csharp: ['int[] samples = {#};', 'foreach (int sample in samples) {'],
  kotlin: ['val samples = intArrayOf(#)', 'for (sample in samples) {'],
  swift: ['let samples = [#]', 'for sample in samples {'],
  dart: ['final samples = [#];', 'for (final sample in samples) {'],
  scala: ['val samples: Array[Long] = Array(#)', 'for (sample <- samples) {'],
  julia: ['samples = [#]', 'for sample in samples'],
  groovy: ['List<Long> samples = [#]', 'for (sample in samples) {'],
  objc: [
    'int samples[] = {#};',
    'for (int pos = 0; pos < sizeof(samples) / sizeof(samples[0]); ++pos) {',
    'int sample = samples[pos];',
  ],
  nim: ['let samples = @[#]', 'for sample in samples:'],
  d: ['long[] samples = [#];', 'foreach (sample; samples) {'],
  pascal: [
    'samples := [#];',
    'for pos := 0 to Length(samples) - 1 do begin',
    'sample := samples[pos];',
  ],
  fortran: [
    'samples = [#]',
    'do pos = 0, size(samples, kind=8) - 1',
    'sample = samples(pos + 1)',
    'end do',
  ],
  ada: [
    'samples : constant Integer_Array (0 .. @) := [#];',
    "for pos in Long_Long_Integer range 0 .. samples'Length - 1 loop",
    'sample := samples (pos);',
    'end loop;',
  ],
  vb: [
    'Dim samples As Long() = {#}',
    'For pos As Long = 0 To samples.Length - 1',
    'Dim sample As Long = samples(pos)',
    'Next',
  ],
  bash: [
    'samples=(#)',
    'for (( pos = 0; pos < ${#samples[@]}; pos++ )); do',
    'sample=$((samples[pos]))',
    'done',
  ],
  matlab: ['samples = [#];', "for sample = builtin('reshape', samples, 1, [])"],
  zig: [
    'const samples: [@]i64 = .{ # };',
    'while (pos < @as(i64, @intCast(samples.len))) : (pos += 1) {',
    'const sample: i64 = samples[@intCast(pos)];',
  ],
  lean: [
    'let samples : Array Int := #[VALUES]',
    'for pos in (0 : Int)...<Int.ofNat samples.size do',
    'let sample : Int := samples[Int.toNat pos]!',
  ],
  gml: [
    'var samples = [#];',
    'for (var pos = 0; pos < array_length(samples); pos++) {',
    'var sample = samples[pos];',
  ],
  'javascript@es5': [
    'var samples = [#];',
    'for (var pos = 0; pos < samples.length; pos++) {',
    'var sample = samples[pos];',
  ],
  python: ['samples = [#]', 'for sample in samples:'],
  php: ['$samples = [#];', 'foreach ($samples as $sample) {'],
  java: [
    'int[] samples = {#};',
    'for (int pos = 0; pos < samples.length; pos++) {',
    'int sample = samples[pos];',
  ],
  cpp: ['std::vector<int> samples = {#};', 'for (int sample : samples) {'],
  perl: ['my $samples = [#];', 'for my $sample (@{$samples}) {'],
  lua: ['local samples = {#}', 'for _, sample in ipairs(samples) do'],
  r: ['samples <- c(#)', 'for (sample in samples) {'],
};

const declarations = {
  pascal: ['samples: array of Int64;', 'pos: Int64;', 'sample: Int64;'],
  fortran: [
    'integer(8), allocatable, dimension(:) :: samples',
    'integer(8) :: pos',
    'integer(8) :: sample',
  ],
  ada: [
    'type Integer_Array is array (Long_Long_Integer range <>) of Long_Long_Integer;',
    'sample : Long_Long_Integer;',
  ],
  zig: ['var pos: i64 = 0;'],
};
const dialects = {
  ...languages,
  python: { print: 'print(%s)', if: 'if %s:', close: '' },
};
const logic = {
  python: ['or', 'and'],
  lua: ['or', 'and'],
  nim: ['or', 'and'],
  zig: ['or', 'and'],
  vb: ['OrElse', 'AndAlso'],
  fortran: ['.or.', '.and.'],
  ada: ['or else', 'and then'],
  pascal: ['or', 'and'],
};
const textPrint = {
  objc: 'puts("%s");',
  perl: 'print "%s\\n";',
  pascal: "WriteLn('%s');",
  fortran: `write (*, '(A)') "%s"`,
  ada: 'Put_Line ("%s");',
  bash: "echo '%s'",
  matlab: "fprintf('%s\\n');",
  zig: 'out.print("%s\\n", .{}) catch {};',
};

function classification(id, syntax, year) {
  const [or, and] = logic[id] ?? ['||', '&&'];
  const item = `${syntax.prefix ?? ''}sample`;
  const zero = (n, equal = false) => {
    if (id === 'fortran') {
      n = `${n}_8`;
    }
    const value = syntax.mod
      ? `${syntax.mod}(${item}, ${n})`
      : `${item} ${syntax.remainder ?? '%'} ${n}`;
    const op = equal ? (syntax.equal ?? '==') : (syntax.different ?? '!=');
    return `(${value} ${op} 0)`;
  };
  return year
    ? `${zero(4)} ${or} (${zero(100, true)} ${and} ${zero(400)})`
    : zero(2);
}

function iterationBody(id, syntax, print, page, add) {
  if (page === 1173) {
    add(
      1,
      print.replace(id === 'bash' ? '@' : '%s', `${syntax.prefix ?? ''}sample`)
    );
  } else {
    const year = page === 5330;
    const out = (label) =>
      (textPrint[id] ?? print.replace('%s', '"%s"')).replace('%s', label);
    const close = syntax.endIf ?? syntax.close ?? '}';
    add(
      1,
      (syntax.if ?? 'if (%s) {').replace('%s', classification(id, syntax, year))
    );
    add(2, out(year ? 'common' : 'odd'));
    add(
      1,
      { python: 'else:', nim: 'else:', vb: 'Else', pascal: 'end else begin' }[
        id
      ] ?? (close === '}' ? '} else {' : 'else')
    );
    add(2, out(year ? 'leap' : 'even'));
    add(1, close);
  }
}

function initialize(id, init, values) {
  const list = values
    .map((n) => (id === 'fortran' ? `${n}_8` : n))
    .join(id === 'bash' ? ' ' : ', ');
  return init
    .replace(id === 'lean' ? 'VALUES' : '#', list)
    .replace('@]', id === 'zig' ? `${values.length}]` : '@]')
    .replace('.. @', `.. ${values.length - 1}`);
}

function listHeader(id, page, syntax) {
  const header =
    id === 'ada' && page !== 1173
      ? syntax.head.split('\n    package Decimal_IO')[0]
      : syntax.head;
  return header ? [header] : [];
}

function structured(target, values, page) {
  const id = aliases[target] ?? (target === 'swift@1' ? 'swift' : target);
  const syntax = dialects[id];
  const print = target === 'swift@1' ? 'println(%s)' : syntax.print;
  const [init, loop, access, end] = loops[id];
  const rows = listHeader(id, page, syntax);
  const level = syntax.level ?? rows.length;
  if (id === 'cpp') {
    rows.unshift('#include <vector>');
  }
  function add(depth, line) {
    if (line) {
      rows.push('    '.repeat(level + depth) + line);
    }
  }
  for (const decl of declarations[id] ?? []) {
    add(0, decl);
  }
  if (syntax.begin && id !== 'ada') {
    rows.push(syntax.begin);
  }
  add(0, initialize(id, init, values));
  if (id === 'ada') {
    rows.push('begin');
  }
  add(0, loop);
  add(1, access);
  iterationBody(id, syntax, print, page, add);
  add(0, end ?? syntax.close ?? '}');
  if (syntax.tail) {
    rows.push(syntax.tail);
  }
  return [...rows, ''].join('\n');
}

const check = process.argv.includes('--check');
for (const [page, revision, values] of cases) {
  const file = new URL(`../../examples/rosetta/${page}.json`, import.meta.url);
  const task = JSON.parse(await readFile(file));
  assert.equal(task.revision, revision);
  const targets = [
    ...Object.keys(loops),
    ...Object.keys(aliases),
    'swift@1',
  ].filter(
    (id) =>
      !['python', 'java', 'lua'].includes(id) &&
      !(
        page === 1173 &&
        ['php', 'cpp', 'perl', 'r', 'swift@1', 'lua@5.1'].includes(id)
      )
  );
  const machines = listMachines(page, values);
  targets.push(...Object.keys(machines));
  for (const target of targets) {
    const source = machines[target] ?? structured(target, values, page);
    if (check) {
      assert.equal(task.sources[target], source, target);
    } else {
      task.sources[target] = source;
    }
  }
  if (!check) {
    await writeFile(file, `${JSON.stringify(task, null, 2)}\n`);
  }
  console.log(page, targets.length, 'list programs');
}
