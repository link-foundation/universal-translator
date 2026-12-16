import { readFile, writeFile } from 'node:fs/promises';
import { realBits } from '../../js/src/formal/machine-reals.js';
import { vectorPrograms } from './vector-programs.mjs';
import { vectorMachines } from './vector-machines.mjs';

const path = new URL('../../examples/rosetta/780.json', import.meta.url);
const original = await readFile(path, 'utf8');
const contract = JSON.parse(original);
const vectors = [
  [],
  ['-2.5'],
  ['-3.0', '4.0', '-12.0'],
  ['1.5', '-2.25', '4.0'],
  ['-0.5', '0.0', '3.0', '2.75', '-1.0', '0.125'],
].map((vector) => vector.join(', '));
const names = ['empty', 'single', 'integers', 'fractional', 'mixed'];

// Each program visits the supplied coordinates and multiplies them by
// themselves. The empty argument deliberately uses each runtime's array syntax.
const calls = (array, print, declare) =>
  vectors
    .map((vector, index) => {
      const literal = array(vector);
      if (!declare) {
        return print(`squaredLength(${literal})`);
      }
      const name = names[index];
      return `${declare(name, literal)}\n${print(`squaredLength(${name})`)}`;
    })
    .join('\n');

const es5 = `function squaredLength(vector) {
    var result = 0.0;
    var offset = vector.length;
    while (offset > 0) {
        offset -= 1;
        var coordinate = vector[offset];
        result = coordinate * coordinate + result;
    }
    return result;
}

${calls(
  (vector) => `[${vector}]`,
  (value) => `console.log(${value});`
)}
`;

const php = `<?php

function squaredLength($vector) {
    $result = 0.0;
    $offset = count($vector);
    while ($offset > 0) {
        $offset -= 1;
        $coordinate = $vector[$offset];
        $result = $coordinate * $coordinate + $result;
    }
    return $result;
}

${calls(
  (vector) => `array(${vector})`,
  (value) => `echo ${value} . "\\n";`
)}
`;

const csharp = `class Program {
    static double squaredLength(double[] vector) {
        double result = 0.0;
        int offset = vector.Length;
        while (offset > 0) {
            offset -= 1;
            double coordinate = vector[offset];
            result = coordinate * coordinate + result;
        }
        return result;
    }

    static void Main() {
${calls(
  (vector) => (vector ? `{${vector}}` : 'new double[0]'),
  (value) => `        System.Console.WriteLine(${value});`,
  (name, literal) => `        double[] ${name} = ${literal};`
)}
    }
}
`;

const vb = `Module Program
    Function SquaredLength(ByVal vector() As Double) As Double
        Dim result As Double = 0.0
        Dim offset As Long = vector.Length
        While offset > 0
            offset -= 1
            Dim coordinate As Double = vector(offset)
            result = coordinate * coordinate + result
        End While
        Return result
    End Function

    Sub Main()
        Dim empty(-1) As Double
        Console.WriteLine(SquaredLength(empty))
${vectors
  .slice(1)
  .map((vector, index) => {
    const name = ['singleton', 'integers', 'fractional', 'mixed'][index];
    return `        Dim ${name} As Double() = {${vector}}\n        Console.WriteLine(SquaredLength(${name}))`;
  })
  .join('\n')}
    End Sub
End Module
`;

const ada = `with Ada.Text_IO; use Ada.Text_IO;

procedure Main is
    package Real_IO is new Float_IO (Long_Float); use Real_IO;
    type Real_Array is array (Long_Long_Integer range <>) of Long_Float;

    function Squared_Length (Vector : Real_Array) return Long_Float is
        Result : Long_Float;
        Offset : Long_Long_Integer;
        Coordinate : Long_Float;
    begin
        Result := 0.0;
        Offset := Vector'Length;
        while Offset > 0 loop
            Offset := Offset - 1;
            Coordinate := Vector (Offset);
            Result := Coordinate * Coordinate + Result;
        end loop;
        return Result;
    end Squared_Length;
begin
    declare
${vectors
  .map((vector, index) => {
    const aggregate = !index
      ? 'others => 0.0'
      : index === 1
        ? `0 => ${vector}`
        : vector;
    const last = vector ? vector.split(', ').length - 1 : -1;
    return `        ${names[index]} : constant Real_Array (0 .. ${last}) := [${aggregate}];`;
  })
  .join('\n')}
    begin
${names.map((name) => `        Put (Squared_Length (${name}), 1, 16, 0); New_Line;`).join('\n')}
    end;
end Main;
`;

const pascal = `program Main;

function SquaredLength(const Vector: array of Double): Double;
var
    Total, Coordinate: Double;
    Offset: Int64;
begin
    Total := 0.0;
    Offset := Length(Vector);
    while Offset > 0 do
    begin
        Offset := Offset - 1;
        Coordinate := Vector[Offset];
        Total := Coordinate * Coordinate + Total;
    end;
    Exit(Total);
end;

var
    ${names.join(', ')}: array of Double;
begin
    SetLength(${names[0]}, 0);
${vectors
  .slice(1)
  .map((vector, index) => `    ${names[index + 1]} := [${vector}];`)
  .join('\n')}
${names.map((name) => `    WriteLn(SquaredLength(${name}));`).join('\n')}
end.
`;

const zig = `const std = @import("std");
var out: *std.Io.Writer = undefined;

fn squaredLength(vector: []const f64) f64 {
    var offset: i64 = @as(i64, @intCast(vector.len));
    var result: f64 = 0.0;
    while (offset > 0) {
        offset -= 1;
        const coordinate: f64 = vector[@intCast(offset)];
        result = coordinate * coordinate + result;
    }
    return result;
}

pub fn main(init: std.process.Init) void {
    var buffer: [4096]u8 = undefined;
    var writer = std.Io.File.stdout().writer(init.io, &buffer);
    out = &writer.interface;
    defer out.flush() catch {};
${vectors
  .map(
    (vector, index) =>
      `    const ${names[index]}: [${vector ? vector.split(', ').length : 0}]f64 = .{${vector}};\n` +
      `    out.print("{d}\\n", .{squaredLength(${names[index]}[0..])}) catch {};`
  )
  .join('\n')}
}
`;

const java14 = `public class Main {
    private static double squaredLength(double[] vector) {
        double result = 0.0;
        int offset = vector.length;
        while (offset > 0) {
            offset -= 1;
            double coordinate = vector[offset];
            result = coordinate * coordinate + result;
        }
        return result;
    }

    public static void main(String[] args) {
${calls(
  (vector) => (vector ? `{${vector}}` : 'new double[0]'),
  (value) => `        System.out.println(${value});`,
  (name, literal) => `        double[] ${name} = ${literal};`
)}
    }
}
`;

const kotlin = `fun squaredLength(vector: DoubleArray): Double {
    var result = 0.0
    var offset = vector.size
    while (offset > 0) {
        offset -= 1
        val coordinate = vector[offset]
        result = coordinate * coordinate + result
    }
    return result
}

fun main() {
${calls(
  (vector) => `doubleArrayOf(${vector})`,
  (value) => `    println(${value})`
)}
}
`;

const swift = `func squaredLength(_ vector: [Double]) -> Double {
    var result = 0.0
    var offset = vector.count
    while offset > 0 {
        offset -= 1
        let coordinate = vector[offset]
        result = coordinate * coordinate + result
    }
    return result
}

${calls(
  (vector) => `[${vector}]`,
  (value) => `print(${value})`
)}
`;

const scala = `object Main {
    def squaredLength(vector: Array[Double]): Double = {
        var result = 0.0
        var offset = vector.length
        while (offset > 0) {
            offset -= 1
            val coordinate = vector(offset)
            result = coordinate * coordinate + result
        }
        return result
    }

    def main(args: Array[String]): Unit = {
${calls(
  (vector) => (vector ? `Array(${vector})` : 'Array.fill(0.toInt)(0.0)'),
  (value) => `        println(${value})`,
  (name, literal) => `        val ${name}: Array[Double] = ${literal}`
)}
    }
}
`;

const dart = `double squaredLength(List<double> vector) {
    var result = 0.0;
    var offset = vector.length;
    while (offset > 0) {
        offset -= 1;
        final coordinate = vector[offset];
        result = coordinate * coordinate + result;
    }
    return result;
}

void main() {
${calls(
  (vector) => (vector ? `[${vector}]` : 'List.filled(0, 0.0)'),
  (value) => `    print(${value});`,
  (name, literal) => `    final ${name} = ${literal};`
)}
}
`;

const nim = `import std/sequtils

proc squaredLength(vector: seq[float]): float =
    var result = 0.0
    var offset = vector.len
    while offset > 0:
        offset -= 1
        let coordinate = vector[offset]
        result = coordinate * coordinate + result
    return result

${calls(
  (vector) => (vector ? `@[${vector}]` : 'newSeqWith(0, 0.0)'),
  (value) => `echo ${value}`
)}
`;

const julia = `function squaredLength(vector)
    result = 0.0
    offset = length(vector)
    while offset > 0
        coordinate = vector[offset]
        result = coordinate * coordinate + result
        offset -= 1
    end
    return result
end

function main()
${calls(
  (vector) => (vector ? `[${vector}]` : 'fill(0.0, 0)'),
  (value) => `    println(${value})`
)}
end

main()
`;

const groovy = `double squaredLength(List<Double> vector) {
    double result = 0.0
    int offset = vector.size()
    while (offset > 0) {
        offset -= 1
        double coordinate = vector[offset]
        result = coordinate * coordinate + result
    }
    return result
}

${calls(
  (vector) => `[${vector}]`,
  (value) => `println(${value})`
)}
`;

const realPrinting = JSON.parse(
  await readFile(
    new URL('../../data/runtime/real-printing.json', import.meta.url),
    'utf8'
  )
);
const d = `import std.stdio;

${realPrinting.d.replaceAll('$TEXT$', 'ut_real_text')}
double squaredLength(double[] vector) {
    double result = 0.0;
    auto offset = vector.length;
    while (offset > 0) {
        offset -= 1;
        double coordinate = vector[offset];
        result = coordinate * coordinate + result;
    }
    return result;
}

void main() {
${calls(
  (vector) => `[${vector}]`,
  (value) => `    writeln(ut_real_text(${value}));`,
  (name, literal) => `    double[] ${name} = ${literal};`
)}
}
`;

const r = `${realPrinting.r.replaceAll('$TEXT$', 'ut_real_text')}
squaredLength <- function(vector) {
    result <- 0.0
    offset <- length(vector)
    while (offset > 0L) {
        coordinate <- vector[offset]
        result <- coordinate * coordinate + result
        offset <- offset - 1L
    }
    return(result)
}

${calls(
  (vector) => `c(${vector})`,
  (value) => `cat(ut_real_text(${value}), "\\n", sep = "")`
)}
`;

const octave = `1;

${realPrinting.matlab.replaceAll('$TEXT$', 'ut_real_text')}
function answer = square_and_sum(coordinates)
    squares = 0.0;
    for coordinate = builtin('reshape', coordinates, 1, [])
        term = coordinate * coordinate;
        squares = term + squares;
    end
    answer = squares;
    return;
end

${vectors
  .map(
    (vector) => `fprintf('%s\\n', ut_real_text(square_and_sum([${vector}])));`
  )
  .join('\n')}
`;

const perl = `use strict;
use warnings;

sub squaredLength {
    my ($coordinates) = @_;
    my $answer = 0.0;
    for my $coordinate (@{$coordinates}) {
        my $square = $coordinate * $coordinate;
        $answer = $square + $answer;
    }
    return $answer;
}

${calls(
  (vector) => `[${vector}]`,
  (value) => `print(${value} . "\\n");`
)}
`;

const nativeRealPrinting = JSON.parse(
  await readFile(
    new URL('../../data/runtime/native-real-printing.json', import.meta.url),
    'utf8'
  )
);
const llvm = `declare ptr @malloc(i64)
declare i32 @printf(ptr, ...)

@newline = private unnamed_addr constant [2 x i8] c"\\0A\\00"

define double @square_and_sum(ptr %vector, i64 %count) {
entry:
  ; @types real array<real> _ real _ real
  %vector.addr = alloca ptr
  %count.addr = alloca i64
  %sum.addr = alloca double
  %offset.addr = alloca i64
  %coordinate.addr = alloca double
  store ptr %vector, ptr %vector.addr
  store i64 %count, ptr %count.addr
  store double ${realBits(0)}, ptr %sum.addr
  %initial = load i64, ptr %count.addr
  store i64 %initial, ptr %offset.addr
  br label %more
more:
  %remaining = load i64, ptr %offset.addr
  %has_next = icmp sgt i64 %remaining, 0
  br i1 %has_next, label %add_square, label %done
add_square:
  %previous = load i64, ptr %offset.addr
  %next = sub i64 %previous, 1
  store i64 %next, ptr %offset.addr
  %index = load i64, ptr %offset.addr
  %coordinates = load ptr, ptr %vector.addr
  %address = getelementptr double, ptr %coordinates, i64 %index
  %coordinate = load double, ptr %address
  store double %coordinate, ptr %coordinate.addr
  %left = load double, ptr %coordinate.addr
  %right = load double, ptr %coordinate.addr
  %square = fmul double %left, %right
  %so_far = load double, ptr %sum.addr
  %total = fadd double %square, %so_far
  store double %total, ptr %sum.addr
  br label %more
done:
  %sum = load double, ptr %sum.addr
  ret double %sum
}

define i32 @main() {
entry:
${names.map((name) => `  %${name}.addr = alloca ptr`).join('\n')}
${vectors
  .map((vector, index) => {
    const name = names[index];
    const elements = vector ? vector.split(', ') : [];
    const values = elements.map(
      (
        value,
        offset
      ) => `  %${name}.base.${offset} = load ptr, ptr %${name}.addr
  %${name}.at.${offset} = getelementptr double, ptr %${name}.base.${offset}, i64 ${offset}
  store double ${realBits(Number(value))}, ptr %${name}.at.${offset}`
    );
    return [
      `  %${name}.new = call ptr @new_real_array(i64 ${elements.length}, double ${realBits(0)})`,
      `  store ptr %${name}.new, ptr %${name}.addr`,
      ...values,
      `  %${name}.values = load ptr, ptr %${name}.addr`,
      `  %${name}.result = call double @square_and_sum(ptr %${name}.values, i64 ${elements.length})`,
      `  call void @ut_print_real(double %${name}.result)`,
      '  call i32 (ptr, ...) @printf(ptr @newline)',
    ].join('\n');
  })
  .join('\n')}
  ret i32 0
}

define private ptr @new_real_array(i64 %length, double %fill) {
entry:
  %bytes = mul i64 %length, 8
  %size = add i64 %bytes, 8
  %block = call ptr @malloc(i64 %size)
  store i64 %length, ptr %block
  %elements = getelementptr i64, ptr %block, i64 1
  br label %test
test:
  %index = phi i64 [ 0, %entry ], [ %next, %initialize ]
  %more = icmp slt i64 %index, %length
  br i1 %more, label %initialize, label %done
initialize:
  %element = getelementptr double, ptr %elements, i64 %index
  store double %fill, ptr %element
  %next = add i64 %index, 1
  br label %test
done:
  ret ptr %elements
}

${nativeRealPrinting.llvm}
`;

const managedRealPrinting = JSON.parse(
  await readFile(
    new URL('../../data/runtime/managed-real-printing.json', import.meta.url),
    'utf8'
  )
);
const cil = `.assembly extern System.Runtime { .publickeytoken = (B0 3F 5F 7F 11 D5 0A 3A) .ver 4:0:0:0 }
.assembly extern System.Console { .publickeytoken = (B0 3F 5F 7F 11 D5 0A 3A) .ver 4:0:0:0 }
.assembly Program { }

.class public abstract sealed auto ansi Program extends [System.Runtime]System.Object
{
    .method public static float64 SquaredLength(float64[] coordinates) cil managed
    {
        .maxstack 2
        .locals init (int64 remaining, float64 sum, float64 coordinate)
        ldarg 0
        ldlen
        conv.i8
        stloc 0
        ldc.r8 0.0
        stloc 1
      Test:
        ldloc 0
        ldc.i8 0
        ble Done
        ldloc 0
        ldc.i8 1
        sub
        stloc 0
        ldarg 0
        ldloc 0
        conv.ovf.i
        ldelem.r8
        stloc 2
        ldloc 2
        ldloc 2
        mul
        ldloc 1
        add
        stloc 1
        br Test
      Done:
        ldloc 1
        ret
    }

    .method public static void Main() cil managed
    {
        .entrypoint
        .maxstack 3
        .locals init (float64[] coordinates)
${vectors
  .map((vector) => {
    const elements = vector ? vector.split(', ') : [];
    const values = elements.map(
      (value, offset) => `        ldloc 0
        ldc.i8 ${offset}
        conv.ovf.i
        ldc.r8 ${value}
        stelem.r8`
    );
    return [
      `        ldc.i8 ${elements.length}`,
      '        ldc.r8 0.0',
      '        call float64[] Program::NewRealArray(int64, float64)',
      '        stloc 0',
      ...values,
      '        ldloc 0',
      '        call float64 Program::SquaredLength(float64[])',
      '        call void Program::PrintReal(float64)',
      '        call void [System.Console]System.Console::WriteLine()',
    ].join('\n');
  })
  .join('\n')}
        ret
    }

    .method private static float64[] NewRealArray(int64 length, float64 fill) cil managed
    {
        .maxstack 3
        ldarg 0
        conv.ovf.i
        newarr [System.Runtime]System.Double
        dup
        ldarg 1
        call void [System.Runtime]System.Array::Fill<float64>(!!0[], !!0)
        ret
    }

${managedRealPrinting.cil}
}
`;

const jvm = `.class public Program
.super java/lang/Object

.method public static squaredLength([DJ)D
    .limit stack 4
    .limit locals 7
    .var 0 is coordinates [D
    .var 1 is remaining J
    .var 3 is sum D
    .var 5 is coordinate D
    ldc2_w 0.0
    dstore 3
Test:
    lload 1
    lconst_0
    lcmp
    ifle Done
    lload 1
    lconst_1
    lsub
    lstore 1
    aload 0
    lload 1
    l2i
    daload
    dstore 5
    dload 5
    dload 5
    dmul
    dload 3
    dadd
    dstore 3
    goto Test
Done:
    dload 3
    dreturn
.end method

.method public static main([Ljava/lang/String;)V
    .limit stack 4
    .limit locals 4
    .var 1 is coordinates [D
    .var 2 is result D
${vectors
  .map((vector) => {
    const elements = vector ? vector.split(', ') : [];
    const values = elements.map(
      (value, offset) => `    aload 1
    ldc2_w ${offset}
    l2i
    ldc2_w ${value}
    dastore`
    );
    return [
      `    ldc2_w ${elements.length}`,
      '    ldc2_w 0.0',
      '    invokestatic Program/newRealArray(JD)[D',
      '    astore 1',
      ...values,
      '    aload 1',
      `    ldc2_w ${elements.length}`,
      '    invokestatic Program/squaredLength([DJ)D',
      '    dstore 2',
      '    dload 2',
      '    invokestatic Program/printReal(D)V',
      '    getstatic java/lang/System/out Ljava/io/PrintStream;',
      '    invokevirtual java/io/PrintStream/println()V',
    ].join('\n');
  })
  .join('\n')}
    return
.end method

.method private static newRealArray(JD)[D
    .limit stack 4
    .limit locals 4
    lload 0
    l2i
    newarray double
    dup
    dload 2
    invokestatic java/util/Arrays/fill([DD)V
    areturn
.end method

${managedRealPrinting.jvm}
`;

const sources = {
  ...vectorPrograms(vectors, names),
  ...vectorMachines(vectors, nativeRealPrinting),
  'swift@1': swift
    .replace('(_ vector:', '(vector:')
    .replaceAll('print(', 'println('),
  'javascript@es5': es5,
  php,
  'php@5': php,
  csharp,
  'csharp@5': csharp,
  vb,
  ada,
  pascal,
  zig,
  matlab: octave,
  perl,
  'java@1.4': java14,
  kotlin,
  swift,
  scala,
  'scala@2.9': scala,
  dart,
  nim,
  julia,
  groovy,
  d,
  r,
  llvm,
  cil,
  jvm,
};

for (const version of ['2', '3.5', '3.12', '3.13']) {
  sources[`python@${version}`] = contract.sources.python;
}
sources['lua@5.1'] = contract.sources.lua;

const check = process.argv.includes('--check');
for (const [target, source] of Object.entries(sources)) {
  if (check && contract.sources[target] !== source) {
    throw new Error(`The ${target} Sum of squares fixture is stale`);
  }
  contract.sources[target] = source;
}
if (!check) {
  await writeFile(path, `${JSON.stringify(contract, null, 2)}\n`);
}
console.log(
  `${check ? 'Checked' : 'Built'} ${Object.keys(sources).length} Sum of squares fixtures`
);
