import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import prior from '../../examples/rosetta/2331.json' with { type: 'json' };
import { assembleWat } from '../../examples/programs/run-wasm.mjs';

// These programs are authored independently of the translator. Edition IDs
// share source when the same loop and output operation exist in both editions.
const reference = `for (let remaining = 10; remaining >= 0; remaining -= 1) {
  console.log(remaining);
}
`;
const loop = (declaration, print, space = '') =>
  `${space}for (${declaration} = 10; term >= 0; term -= 1) {
${space}    ${print}
${space}}`;
const braceProgram = (header, declaration, output, footer = '}\n') =>
  `${header}\n${loop(declaration, output, '    ')}\n${footer}`;
const c = braceProgram(
  '#include <stdio.h>\n\nint main(void) {',
  'int term',
  'printf("%d\\n", term);',
  '    return 0;\n}\n'
);
const sourceFile = (file) =>
  fileURLToPath(
    new URL(`../../examples/rosetta/loops-downward/${file}`, import.meta.url)
  );
const java = await readFile(sourceFile('Main.java'), 'utf8');
const csharp = braceProgram(
  'using System;\n\npublic static class MainProgram {\n  public static void Main() {',
  'int term',
  'Console.WriteLine(term);',
  '  }\n}\n'
);
const python = 'for term in range(10, -1, -1):\n    print(term)\n';
const lua = 'for term = 10, 0, -1 do\n    print(term)\nend\n';
const php = `<?php
for ($term = 10; $term >= 0; $term -= 1) {
    echo $term, "\\n";
}
`;
const scala = `object Main {
  def main(args: Array[String]): Unit = {
    for (term <- 10 to 0 by -1) {
      println(term)
    }
  }
}
`;

function useFirstMachineLoop(target, start, end, changes) {
  const secondLoop = prior.sources[target].indexOf(`\n${start}:`);
  const epilogue = prior.sources[target].indexOf(`\n${end}:`, secondLoop + 1);
  if (secondLoop < 0 || epilogue < 0) {
    throw new Error(`Missing labels in the independent ${target} progression`);
  }
  let code =
    prior.sources[target].slice(0, secondLoop) +
    prior.sources[target].slice(epilogue);
  for (const [before, after] of [...changes, [start.trim(), end.trim()]]) {
    if (!code.includes(before)) {
      throw new Error(
        `Missing ${before} in the independent ${target} progression`
      );
    }
    code = code.replace(before, after);
  }
  return code;
}

const sources = {
  ada: `with Ada.Text_IO; use Ada.Text_IO;

procedure Main is
   package Decimal_IO is new Integer_IO (Integer);
   use Decimal_IO;
begin
   for Term in reverse 0 .. 10 loop
      Put (Term, 0);
      New_Line;
   end loop;
end Main;
`,
  arm64: useFirstMachineLoop('arm64', '.Lmain_multiples_start', '.Lmain_done', [
    ['mov x0, #-4', 'mov x0, #10'],
    ['mov x0, #7', 'mov x0, #0'],
    ['b.gt ', 'b.lt '],
    ['mov x0, #3', 'mov x0, #1'],
    ['add x0, x0, x1', 'sub x0, x0, x1'],
  ]),
  bash: `#!/usr/bin/env bash
for (( term = 10; term >= 0; term -= 1 )); do
    printf '%s\\n' "$term"
done
`,
  c,
  cil: useFirstMachineLoop('cil', '      MultiplesStart', '      Done', [
    ['ldc.i8 -4', 'ldc.i8 10'],
    ['ldc.i8 7', 'ldc.i8 0'],
    ['bgt ', 'blt '],
    ['ldc.i8 3\n        add', 'ldc.i8 1\n        sub'],
  ]),
  cpp: braceProgram(
    '#include <iostream>\n\nint main() {',
    'int term',
    'std::cout << term << std::endl;',
    '    return 0;\n}\n'
  ),
  csharp,
  'csharp@5': csharp,
  d: braceProgram(
    'import std.stdio;\n\nvoid main() {',
    'int term',
    'writeln(term);'
  ),
  dart: braceProgram(
    "import 'dart:io';\n\nvoid main() {",
    'int term',
    'stdout.writeln(term);'
  ),
  fortran: `program countdown
  implicit none
  integer :: term
  do term = 10, 0, -1
    write (*, '(I0)') term
  end do
end program countdown
`,
  gas: useFirstMachineLoop('gas', '.Lmain_multiples_start', '.Lmain_done', [
    ['pushq $-4', 'pushq $10'],
    ['pushq $7', 'pushq $0'],
    ['jg ', 'jl '],
    ['pushq $3', 'pushq $1'],
    ['addq %rcx, %rax', 'subq %rcx, %rax'],
  ]),
  gml: `${loop('var term', 'show_debug_message(term);')}\n`,
  go: `package main

import "fmt"

func main() {
    for term := 10; term >= 0; term -= 1 {
        fmt.Println(term)
    }
}
`,
  groovy: `${loop('int term', 'println(term)')}\n`,
  java,
  'java@1.4': java,
  'javascript@es5': `${loop('var term', 'console.log(term);')}\n`,
  julia: 'for term in 10:-1:0\n    println(term)\nend\n',
  jvm: useFirstMachineLoop('jvm', 'multiples_start', 'done', [
    ['ldc2_w -4', 'ldc2_w 10'],
    ['ldc2_w 7', 'ldc2_w 0'],
    ['ifgt ', 'iflt '],
    ['ldc2_w 3\n    ladd', 'ldc2_w 1\n    lsub'],
  ]),
  kotlin: `fun main() {
    for (term in 10 downTo 0) {
        println(term)
    }
}
`,
  lean: `def main : IO Unit := do
  let mut term : Int := 10
  while term >= 0 do
    IO.println term
    term := term - 1
`,
  lua,
  'lua@5.1': lua,
  llvm: useFirstMachineLoop('llvm', 'multiples_start', 'done', [
    ['store i64 -4', 'store i64 10'],
    ['icmp sgt i64 %first_term, 7', 'icmp slt i64 %first_term, 0'],
    ['add i64 %first_current, 3', 'sub i64 %first_current, 1'],
  ]),
  matlab: "for term = 10:-1:0\n    fprintf('%d\\n', term);\nend\n",
  nasm: useFirstMachineLoop('nasm', '.multiples_start', '.done', [
    ['push -4', 'push 10'],
    ['push 7', 'push 0'],
    ['jg ', 'jl '],
    ['push 3', 'push 1'],
    ['add rax, rcx', 'sub rax, rcx'],
  ]),
  nim: 'for term in system.countdown(10, 0):\n  echo term\n',
  objc: c,
  pascal: `program Countdown;
var
  Term: Int64;
begin
  for Term := 10 downto 0 do
    WriteLn(Term);
end.
`,
  perl: `use strict;
use warnings;

for (my $term = 10; $term >= 0; $term -= 1) {
    print $term, "\\n";
}
`,
  php,
  'php@5': php,
  python,
  'python@2': python,
  'python@3.12': python,
  'python@3.13': python,
  'python@3.5': python,
  r: 'for (term in base::seq.int(10L, 0L, by = -1L)) {\n    cat(term, "\\n", sep="")\n}\n',
  ruby: '(10).step(0, -1) do |term|\n  puts term\nend\n',
  rust: `fn main() {
    for term in (0..=10).rev() {
        println!("{}", term);
    }
}
`,
  scala,
  'scala@2.9': scala,
  sql: `WITH RECURSIVE initial(ordinal, term) AS (
  VALUES (0, 10)
), progression(ordinal, term) AS (
  SELECT ordinal, term FROM initial
  UNION ALL
  SELECT ordinal + 1, term - 1 FROM progression WHERE term >= 0
)
SELECT term FROM progression WHERE term >= 0 ORDER BY ordinal;
`,
  swift:
    'for term in Swift.stride(from: 10, through: 0, by: -1) {\n    print(term)\n}\n',
  typescript: `${loop('let term: number', 'console.log(term);')}\n`,
  vb: `Module Countdown
    Sub Main()
        For term As Long = 10 To 0 Step -1
            Console.WriteLine(term)
        Next
    End Sub
End Module
`,
  wat: await readFile(sourceFile('countdown.wat'), 'utf8'),
  zig: prior.sources.zig
    .replace('term: i64 = -4', 'term: i64 = 10')
    .replace('term <= 7', 'term >= 0')
    .replace('term += 3', 'term -= 1')
    .replace(/\n {4}term = 0;[\s\S]*\n\}/u, '\n}'),
  rocq: prior.sources.rocq
    .replace('first : Z := (-4)', 'first : Z := 10')
    .replace('first <=? 7', '0 <=? first')
    .replace('first + 3', 'first - 1')
    .replace(/ {2}let second : Z := 0 in\n[\s\S]*?(?= {2}pure tt\)\.)/u, ''),
};

const path = new URL('../../examples/rosetta/1181.json', import.meta.url);
const existing = await readFile(path, 'utf8').then(JSON.parse, (error) => {
  if (error.code !== 'ENOENT') {
    throw error;
  }
  return {};
});
const directory = await mkdtemp(join(tmpdir(), 'rosetta-countdown-'));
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
    sourceFile('Main.java'),
  ]);
  javaClass = await readFile(join(directory, 'Main.class'));
} finally {
  await rm(directory, { recursive: true, force: true });
}
const wasm = assembleWat(sourceFile('countdown.wat'));
const contract = {
  revision: 420055,
  source: reference,
  // Keep previously generated controlled profiles.
  sources: { ...existing.sources, ...sources },
  runs: [{ stdout: '10\n9\n8\n7\n6\n5\n4\n3\n2\n1\n0\n' }],
  binaries: {
    wasm: [wasm.toString('base64')],
    'jvm-class': [javaClass.toString('base64')],
  },
};
if (process.argv.includes('--check')) {
  assert.deepEqual(
    existing,
    contract,
    'The independently authored countdown fixtures are stale'
  );
} else {
  await writeFile(path, `${JSON.stringify(contract, null, 2)}\n`);
}
