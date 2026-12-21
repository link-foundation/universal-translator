// Issue 23: the routine each target prints a real with, against JavaScript.
//
// The selected routines of data/runtime/real-printing.json are compiled into a program
// that reads the bit patterns of doubles and prints each one. Every line must
// equal what JavaScript prints for the same double, which is the output the
// native check of the example programs expects.
//
//   node experiments/issue-23-real-printing-stress.mjs [count] [language ...]
//
// The count is the number of doubles (20000 unless given): the powers of two
// and their neighbours, the subnormals, halfway cases, not-a-number and the
// infinities, and random bit patterns for the rest.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const routines = JSON.parse(
  readFileSync(join(root, 'data/runtime/real-printing.json'), 'utf8')
);
const indented = (text, indent) =>
  text
    .trimEnd()
    .split('\n')
    .map((line) => (line ? indent + line : line))
    .join('\n');
const routine = (id, name, indent = '') =>
  indented(routines[id].replaceAll('$TEXT$', name), indent);

const cProgram = () => `#include <inttypes.h>
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

${routine('c', 'ut_real_text')}

int main(void) {
    uint64_t bits;
    while (scanf("%" SCNu64, &bits) == 1) {
        double value;
        memcpy(&value, &bits, sizeof value);
        puts(ut_real_text(value).text);
    }
    return 0;
}
`;

const programs = {
  c: {
    file: 'main.c',
    build: ['gcc', '-std=c11', '-Wall', '-Werror', '-o', 'main'],
    source: cProgram,
  },
  objc: {
    file: 'main.m',
    build: [
      process.env.OBJC_CC ?? 'gcc',
      '-std=gnu11',
      '-Wall',
      '-Werror',
      '-o',
      'main',
    ],
    source: cProgram,
  },
  fortran: {
    file: 'main.f90',
    build: ['gfortran', '-std=f2018', '-Wall', '-Werror', '-o', 'main'],
    source: () => `program main
    implicit none
    integer(8) :: bits, high, low
    integer :: status, length
    character(len=32) :: line

    do
        read (*, '(a)', iostat=status) line
        if (status /= 0) exit
        length = len_trim(line)
        ! A pattern above the largest signed integer is read in two parts.
        if (length > 19 .or. (length == 19 .and. line(:19) > '9223372036854775807')) then
            read (line(:length - 9), *) high
            read (line(length - 8:length), *) low
            bits = (high - 9223372036_8) * 1000000000_8 + (low - 854775808_8)
            bits = ibset(bits, 63)
        else
            read (line, *) bits
        end if
        print '(*(g0))', real_text(transfer(bits, 1.0d0))
    end do

contains

${routine('fortran', 'real_text', '    ')}
end program main
`,
  },
  pascal: {
    file: 'main.pas',
    build: ['fpc', '-v0', '-Sew', '-omain'],
    source: () => `program Main;

${routine('pascal', 'RealText')}

var
    Bits: QWord;
    Number: Double;
begin
    while not Eof do
    begin
        ReadLn(Bits);
        Move(Bits, Number, 8);
        WriteLn(RealText(Number));
    end;
end.
`,
  },
  ada: {
    file: 'main.adb',
    build: ['gnatmake', '-q', '-gnat2022', '-gnatwa', '-gnatwe'],
    source: () => `with Ada.Text_IO; use Ada.Text_IO;
with Ada.Numerics.Big_Numbers.Big_Integers;
with Ada.Strings.Fixed;
with Ada.Unchecked_Conversion;
with Interfaces;

procedure Main is
${routine('ada', 'Real_Text', '    ')}

    type Bit_Pattern is new Interfaces.Unsigned_64;
    function To_Real is new Ada.Unchecked_Conversion (Bit_Pattern, Long_Float);
    package Bit_IO is new Modular_IO (Bit_Pattern);
    Bits : Bit_Pattern;
begin
    while not End_Of_File loop
        Bit_IO.Get (Bits);
        Skip_Line;
        Put_Line (Real_Text (To_Real (Bits)));
    end loop;
end Main;
`,
  },
  lean: {
    file: 'main.lean',
    run: ['lean', '-Dlinter.unusedVariables=false', '--run'],
    source: () => `${routine('lean', 'realText')}

partial def loop (input : IO.FS.Stream) : IO Unit := do
  let line ← input.getLine
  if line.isEmpty then
    return
  IO.println (realText (Float.ofBits (UInt64.ofNat line.trimAscii.toString.toNat!)))
  loop input

def main : IO Unit := do
  loop (← IO.getStdin)
`,
  },
};

function doubles(count) {
  const values = [
    3.75,
    -40,
    98.6,
    99.5,
    0.5,
    37.5,
    -17.5,
    17.828125,
    0,
    -0,
    0.1,
    0.3,
    0.1 + 0.2,
    1e21,
    1e-7,
    123456789012345680000,
    1.5e300,
    5e-324,
    1e-323,
    1.5e-323,
    1.7976931348623157e308,
    2.2250738585072014e-308,
    Number('7.120236347223045e-307'),
    2 ** 53 + 2,
    0.000001,
    0.0000012345,
    100,
    1e20,
    123.456,
    1e22,
    4.35,
    0.000035,
    2.5e-5,
    1.2345678901234567,
    1e23,
    9.5e-7,
    999999999999999900000,
    1e300,
    1.797e308,
    1.795e308,
    1 / 3,
    2 / 3,
    1e-5,
    123456.789,
    // Halfway between two shortest texts: the even digit is the one kept.
    1125899906842624.25,
    1125899906842624.75,
    2 ** 51 + 0.5,
    2 ** 51 + 1.5,
    2 ** 52 + 1,
    9007199254740992,
    5e-324 * 3,
    Infinity,
    -Infinity,
    NaN,
  ];
  for (let power = -1074; power <= 1023; power += 1) {
    const unit = 2 ** power;
    values.push(unit, unit * 3, -unit * (1 + 2 ** -52), unit * (1 - 2 ** -53));
  }
  for (let index = 1; index < 3000; index += 1) {
    values.push(index * 5e-324, index / 100, index * 0.1, index / 7, index);
    values.push(index * 1e15, 10 ** ((index % 600) - 300));
  }
  const view = new DataView(new ArrayBuffer(8));
  let seed = 12345;
  const random = () => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0);
  while (values.length < count) {
    view.setUint32(0, random());
    view.setUint32(4, random());
    values.push(view.getFloat64(0));
  }
  return values.slice(0, Math.max(count, 1)).map((value) => {
    view.setFloat64(0, value);
    return {
      bits: view.getBigUint64(0).toString(),
      text: Object.is(value, -0) ? '-0' : String(value),
    };
  });
}

const [first, ...rest] = process.argv.slice(2);
const count = /^\d+$/u.test(first ?? '') ? Number(first) : 20000;
const named = /^\d+$/u.test(first ?? '') ? rest : process.argv.slice(2);
const languages = named.length ? named : Object.keys(programs);
const cases = doubles(count);
const input = `${cases.map(({ bits }) => bits).join('\n')}\n`;
let failed = false;
for (const id of languages) {
  const { file, build, run, source } = programs[id];
  const directory = mkdtempSync(join(tmpdir(), `real-printing-${id}-`));
  try {
    writeFileSync(join(directory, file), source());
    const options = { cwd: directory, input, maxBuffer: cases.length * 64 };
    if (build) {
      execFileSync(build[0], [...build.slice(1), file], {
        cwd: directory,
        stdio: ['ignore', 'ignore', 'inherit'],
      });
    }
    const output = build
      ? execFileSync('./main', [], options)
      : execFileSync(run[0], [...run.slice(1), file], options);
    const lines = output.toString().split('\n');
    const wrong = cases.flatMap(({ bits, text }, index) =>
      lines[index] === text ? [] : [{ bits, text, printed: lines[index] }]
    );
    failed ||= wrong.length > 0;
    console.log(`${id}: ${cases.length - wrong.length} of ${cases.length}`);
    for (const { bits, text, printed } of wrong.slice(0, 10)) {
      console.log(`  ${bits}: expected ${text}, printed ${printed}`);
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
process.exitCode = failed ? 1 : 0;
