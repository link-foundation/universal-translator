import { readFileSync } from 'node:fs';
import { expect, it } from 'test-anywhere';
import { definitionLines } from '../src/translation/definitions.js';
import { languageSyntax } from '../src/formal/languages.js';
import { translatePair } from '../src/live/translate-pair.js';

function example(name, ext, from, to) {
  const input = readFileSync(
    `examples/programs/translated/${name}/${name}.${ext}`,
    'utf8'
  );
  const result = translatePair({ input, from, to, mode: 'context-dependent' });
  expect(result.errors).toEqual([]);
  return (line) => result.lineMap.filter(([a]) => a === line).map(([, b]) => b);
}

it('keeps adjacent operators and string delimiters separate when aligning Bash', () => {
  const rows = example('repeat-a-string', 'groovy', 'groovy', 'bash');
  expect(rows(4)).toEqual([7]);
  expect(rows(9)).toEqual([12, 13]);
  expect(rows(10)).toEqual([14, 15]);
});

it('relates explicit Pascal declarations and assignments to implicit Perl declarations', () => {
  const rows = example('linear-search', 'pas', 'pascal', 'perl');
  for (let i = 5; i <= 8; i++) {
    expect(rows(i)).toEqual([i]);
    expect(rows(i + 8)).toEqual([i]);
  }
  expect(rows(9)).toEqual([9]);
  expect(rows(10)).toEqual([9]);
  expect(rows(19)).toEqual([9]);
});

it('links Fortran and Ada array element bindings to the collapsed loop', () => {
  const fortran = example('linear-search', 'f90', 'fortran', 'perl');
  expect(fortran(4)).toEqual([5]);
  for (const line of [8, 9, 16]) {
    expect(fortran(line)).toEqual([9]);
  }
  const ada = example('linear-search', 'adb', 'ada', 'perl');
  expect(ada(14)).toEqual([9]);
  expect(ada(24)).toEqual([9]);
});

it('pairs declarations on both sides by binding within the same loop', () => {
  const rows = example('linear-search', 'pas', 'pascal', 'fortran');
  for (let i = 5; i <= 10; i++) {
    expect(rows(i).includes(i - 1)).toBe(true);
  }
  expect(rows(9).includes(9)).toBe(false);
  expect(rows(10).includes(8)).toBe(false);
});

it('maps Ada string output to both the NASM data definition and its use', () => {
  const rows = example('sum-digits-of-an-integer', 'adb', 'ada', 'nasm');
  expect(rows(23).includes(10)).toBe(true);
  expect(rows(23).includes(67)).toBe(true);
});

it('links a shared data constant to both uses, including in reverse', () => {
  for (const to of ['nasm', 'gas', 'arm64', 'llvm', 'wat']) {
    const input = 'console.log("hello");\nconsole.log("hello");\n';
    const result = translatePair({ input, from: 'javascript', to });
    const row = result.text
      .split('\n')
      .findIndex((line) => line.includes('hello'));
    const reverse = translatePair({
      input: result.text,
      from: to,
      to: 'javascript',
    });
    expect({
      to,
      uses: result.lineMap.filter(([, b]) => b === row).map(([a]) => a),
    }).toEqual({ to, uses: [0, 1] });
    expect({
      to,
      uses: reverse.lineMap.filter(([a]) => a === row).map(([, b]) => b),
    }).toEqual({ to, uses: [0, 1] });
  }
});

it('pairs machine locals with their first assignments in both directions', () => {
  const input = readFileSync(
    'examples/programs/translated/linear-search/linear-search.pl',
    'utf8'
  );
  for (const [to, first] of [
    ['jvm', 8],
    ['cil', 13],
    ['llvm', 13],
    ['wat', 12],
    ['nasm', 17],
    ['gas', 13],
    ['arm64', 13],
  ]) {
    const forward = translatePair({ input, from: 'perl', to });
    const back = translatePair({ input: forward.text, from: to, to: 'perl' });
    expect(forward.errors).toEqual([]);
    expect(back.errors).toEqual([]);
    for (const [map, side] of [
      [forward.lineMap, 1],
      [back.lineMap, 0],
    ]) {
      const rows = (row) =>
        map.filter((pair) => pair[side] === row).map((pair) => pair[1 - side]);
      if (to === 'cil') {
        expect(rows(first)).toEqual([5, 6, 7, 8, 9]);
      } else {
        for (const [i, row] of [5, 6, 7, 8, 9, 9].entries()) {
          expect([to, side, i, rows(first + i)]).toEqual([to, side, i, [row]]);
        }
      }
    }
  }
});

it('keeps separate Pascal names when aligning declarations to Perl assignments', () => {
  const input = readFileSync(
    'examples/programs/translated/linear-search/linear-search.pas',
    'utf8'
  )
    .replaceAll('Wanted', 'My_Value')
    .replaceAll('Position', 'MyValue');
  const result = translatePair({ input, from: 'pascal', to: 'perl' });
  expect(result.errors).toEqual([]);
  expect(result.text).toContain('my $My_Value = 53;\nmy $MyValue = -1;');
  expect(result.lineMap.filter(([a]) => [6, 7, 14, 15].includes(a))).toEqual([
    [6, 6],
    [7, 7],
    [14, 6],
    [15, 7],
  ]);
});

const scale =
  'function scaleValue(inputValue) {\n    const innerValue = inputValue * 2;\n    return innerValue;\n}\nconst firstValue = 42;\nconst lastValue = scaleValue(firstValue);\nconsole.log(lastValue);\n';

it('links routine headers, parameter slots and their setup both ways', () => {
  const input = scale;
  for (const [to, markers] of [
    [
      'nasm',
      [
        'scale_value:',
        '%push scale_value',
        '%define %$input_value ',
        'mov %$input_value, rdi',
      ],
    ],
    [
      'gas',
      [
        '.type scale_value, @function',
        'scale_value:',
        '.set scale_value.input_value',
        'movq %rdi, scale_value.input_value',
      ],
    ],
    [
      'arm64',
      [
        '.type scale_value, %function',
        'scale_value:',
        '.set scale_value.input_value',
        'str x0, [x29, #scale_value.input_value',
      ],
    ],
    ['jvm', ['.method public static scaleValue(', '.var 0 is inputValue']],
    ['cil', ['.method public static int64 ScaleValue(']],
    [
      'llvm',
      [
        'define i64 @scale_value(',
        '%input_value.addr = alloca',
        'store i64 %input_value, ptr %input_value.addr',
      ],
    ],
    ['wat', ['(func $scale_value ']],
    [
      'fortran',
      [
        'recursive integer(8) function scale_value(',
        'integer(8), value :: input_value',
      ],
    ],
    ['agda', ['f-scale-value : ', 'f-scale-value a-input-value = ']],
  ]) {
    const forward = translatePair({ input, from: 'javascript', to });
    const back = translatePair({
      input: forward.text,
      from: to,
      to: 'javascript',
    });
    expect(forward.errors).toEqual([]);
    expect(back.errors).toEqual([]);
    for (const marker of markers) {
      const row = forward.text
        .split('\n')
        .findIndex((line) => line.trim().startsWith(marker));
      expect([
        to,
        marker,
        forward.lineMap.some(([a, b]) => a === 0 && b === row),
        back.lineMap.some(([a, b]) => a === row && b === 0),
      ]).toEqual([to, marker, true, true]);
    }
  }
});

it('ignores commented and ambiguous routine spellings', () => {
  const syntax = ['javascript', 'nasm'].map((id) => languageSyntax(id));
  const target = 'scale_value:\n%push scale_value\n';
  const header = 'function scaleValue(value) {';
  for (const text of [
    `/*\n${header}\n*/`,
    `${header}\n}\nfunction scale_value() {`,
  ]) {
    expect(definitionLines([text, target], syntax, [])).toEqual([]);
  }
});

it('uses the actual shell and Perl parameter binding row', () => {
  for (const [from, row] of [
    ['bash', 2],
    ['perl', 4],
  ]) {
    const { text: input } = translatePair({
      input: scale,
      from: 'javascript',
      to: from,
    });
    const forward = translatePair({ input, from, to: 'nasm' });
    const back = translatePair({ input: forward.text, from: 'nasm', to: from });
    for (const [i, line] of [11, 12, 17, 18].entries()) {
      const owner = [row - 1, row, row, row + 1][i];
      expect(forward.lineMap.filter(([, b]) => b === line)).toEqual([
        [owner, line],
      ]);
      expect(back.lineMap.filter(([a]) => a === line)).toEqual([[line, owner]]);
    }
  }
});
