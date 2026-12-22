import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import loops from '../../examples/rosetta/1181.json' with { type: 'json' };
import { assembleWat } from '../../examples/programs/run-wasm.mjs';
import { machineCubeSums } from './sum-first-cubes-machine-sources.mjs';

const file = (name) =>
  new URL(`../../examples/rosetta/sum-first-cubes/${name}`, import.meta.url);

const source = await readFile(file('reference.js'), 'utf8');
const java = await readFile(file('Main.java'), 'utf8');
const wat = await readFile(file('cubes.wat'), 'utf8');
const sql = await readFile(file('cubes.sql'), 'utf8');

// The independent implementations add the term to a running triangular
// number and print its square. The reference accumulates cubes directly.
const square = 'triangle * triangle';
const update = 'triangle = triangle + term';
const cStyle = (declaration, term, print, space = '') =>
  `${space}${declaration} = 0;
${space}for (${term} = 0; term < 50; term += 1) {
${space}    ${update};
${space}    ${print(square)};
${space}}`;
const cProgram = (header, term, print, footer = '}\n') =>
  `${header}\n${cStyle(`${term} triangle`, `${term} term`, print, '    ')}\n${footer}`;
const c = cProgram(
  '#include <stdio.h>\n\nint main(void) {',
  'int',
  (value) => `printf("%d\\n", ${value})`,
  '    return 0;\n}\n'
);
const csharp = `using System;

public static class MainProgram {
  public static void Main() {
${cStyle('int triangle', 'int term', (value) => `Console.WriteLine(${value})`, '    ')}
  }
}
`;
const kotlin = `fun main() {
    var triangle: Int = 0
    for (term in 0..49) {
        ${update}
        println(${square})
    }
}
`;
const python = `triangle = 0
for term in range(50):
    ${update}
    print(${square})
`;
const lua = `local triangle = 0
for term = 0, 49 do
    ${update}
    print(${square})
end
`;
const php = `<?php
$triangle = 0;
for ($term = 0; $term < 50; $term += 1) {
    $triangle = $triangle + $term;
    echo $triangle * $triangle, "\\n";
}
`;
const scala = `object Main {
  def main(args: Array[String]): Unit = {
    var triangle: Int = 0
    for (term <- 0 to 49) {
      ${update}
      println(${square})
    }
  }
}
`;

const sources = {
  ada: `with Ada.Text_IO; use Ada.Text_IO;

procedure Main is
   package Decimal_IO is new Integer_IO (Long_Long_Integer);
   use Decimal_IO;
   Triangle : Long_Long_Integer := 0;
begin
   for Term in Long_Long_Integer range 0 .. 49 loop
      Triangle := Triangle + Term;
      Put (Triangle * Triangle, 0);
      New_Line;
   end loop;
end Main;
`,
  bash: `#!/usr/bin/env bash
triangle=0
for (( term = 0; term < 50; term += 1 )); do
    triangle=$((triangle + term))
    printf '%s\\n' "$((triangle * triangle))"
done
`,
  c,
  cpp: cProgram(
    '#include <iostream>\n\nint main() {',
    'int',
    (value) => `std::cout << (${value}) << std::endl`,
    '    return 0;\n}\n'
  ),
  csharp,
  'csharp@5': csharp,
  d: cProgram(
    'import std.stdio;\n\nvoid main() {',
    'int',
    (value) => `writeln(${value})`
  ),
  dart: cProgram(
    "import 'dart:io';\n\nvoid main() {",
    'int',
    (value) => `stdout.writeln(${value})`
  ),
  fortran: `program cubes
  implicit none
  integer :: term
  integer :: triangle
  triangle = 0
  do term = 0, 49
    ${update}
    write (*, '(I0)') ${square}
  end do
end program cubes
`,
  go: `package main

import "fmt"

func main() {
    var triangle int = 0
    for term := 0; term < 50; term += 1 {
        ${update}
        fmt.Println(${square})
    }
}
`,
  gml: `${cStyle('var triangle', 'var term', (value) => `show_debug_message(${value})`)}\n`,
  groovy: `${cStyle('int triangle', 'int term', (value) => `println(${value})`)}\n`,
  java,
  'java@1.4': java,
  'javascript@es5': `${cStyle('var triangle', 'var term', (value) => `console.log(${value})`)}\n`,
  julia: `function main()
    triangle = 0
    for term in 0:49
        ${update}
        println(${square})
    end
end

main()
`,
  kotlin,
  lean: `def main : IO Unit := do
  let mut term : Int := 0
  let mut triangle : Int := 0
  while term < 50 do
    triangle := triangle + term
    IO.println (${square})
    term := term + 1
`,
  lua,
  'lua@5.1': lua,
  matlab: `triangle = 0;
for term = 0:49
    ${update};
    fprintf('%d\\n', ${square});
end
`,
  nim: `var triangle: int = 0
for term in 0..49:
  ${update}
  echo ${square}
`,
  objc: c,
  pascal: `program Cubes;
var
  Term, Triangle: Int64;
begin
  Triangle := 0;
  for Term := 0 to 49 do
  begin
    Triangle := Triangle + Term;
    WriteLn(Triangle * Triangle);
  end;
end.
`,
  perl: `use strict;
use warnings;
my $triangle = 0;
for (my $term = 0; $term < 50; $term += 1) {
    $triangle = $triangle + $term;
    print $triangle * $triangle, "\\n";
}
`,
  php,
  'php@5': php,
  python,
  'python@2': python,
  'python@3.12': python,
  'python@3.13': python,
  'python@3.5': python,
  r: `triangle <- 0L
for (term in base::seq.int(0L, 49L, by = 1L)) {
    triangle <- triangle + term
    cat(${square}, "\\n", sep="")
}
`,
  rocq: `${loops.sources.rocq.split('Definition main : Action')[0]}Definition main : Action unit unit := (
  let triangle : Z := 0 in
  triangle <- for_range (0) (50)
    (fun term triangle =>
      let triangle := triangle + term in
      print_line (show (${square})) ;;
      pure triangle) triangle ;;
  pure tt).
Eval vm_compute in run main.
`,
  ruby: `triangle = 0
(0).step(49, 1) do |term|
  ${update}
  puts ${square}
end
`,
  rust: `fn main() {
    let mut triangle: i64 = 0;
    for term in 0..50 {
        ${update};
        println!("{}", ${square});
    }
}
`,
  scala,
  'scala@2.9': scala,
  sql,
  swift: `var triangle: Int = 0
for term in 0..<50 {
    ${update}
    print(${square})
}
`,
  typescript: `${cStyle('let triangle: number', 'let term: number', (value) => `console.log(${value})`)}\n`,
  vb: `Module Cubes
    Sub Main()
        Dim Triangle As Long = 0
        For Term As Long = 0 To 49
            Triangle = Triangle + Term
            Console.WriteLine(Triangle * Triangle)
        Next
    End Sub
End Module
`,
  wat,
  zig: `${loops.sources.zig.split('    var term: i64')[0]}    var term: i64 = 0;
    var triangle: i64 = 0;
    while (term < 50) {
        ${update};
        out.print("{d}\\n", .{${square}}) catch {};
        term += 1;
    }
}
`,
  ...machineCubeSums(loops.sources),
};

const path = new URL('../../examples/rosetta/13628.json', import.meta.url);
const existing = await readFile(path, 'utf8').then(JSON.parse, (error) => {
  if (error.code !== 'ENOENT') {
    throw error;
  }
  return {};
});
const directory = await mkdtemp(join(tmpdir(), 'rosetta-cubes-'));
let javaClass;
try {
  execFileSync(process.env.JAVAC || 'javac', [
    // Preserve Java 8 bytecode for the fixtures on newer JDKs.
    '-Xlint:-options',
    '--release',
    '8',
    '-g:none',
    '-d',
    directory,
    fileURLToPath(file('Main.java')),
  ]);
  javaClass = await readFile(join(directory, 'Main.class'));
} finally {
  await rm(directory, { recursive: true, force: true });
}
const wasm = assembleWat(fileURLToPath(file('cubes.wat')));
const stdout = `${Array.from({ length: 50 }, (_, index) => {
  const term = BigInt(index);
  const triangular = (term * (term + 1n)) / 2n;
  return triangular ** 2n;
}).join('\n')}\n`;
const contract = {
  revision: 420674,
  source,
  sources: { ...existing.sources, ...sources },
  runs: [{ stdout }],
  binaries: {
    wasm: [wasm.toString('base64')],
    'jvm-class': [javaClass.toString('base64')],
  },
};
if (process.argv.includes('--check')) {
  assert.deepEqual(
    existing,
    contract,
    'The independently authored cube sums are stale'
  );
} else {
  await writeFile(path, `${JSON.stringify(contract, null, 2)}\n`);
}
