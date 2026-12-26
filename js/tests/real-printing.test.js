import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'test-anywhere';

import { createTranslator } from '../../js/src/index.js';
import {
  expectedRealTranslations,
  realPrintingTargets,
} from '../../examples/printing/verify-reals.mjs';

const translator = createTranslator();
const write = (source, target) =>
  translator.translate(source, 'javascript', target);
const read = (source, language) =>
  translator.translate(source, language, 'javascript');

// The name the routine has in each target, and a real printed through it.
const routine = {
  fortran: { name: 'real_text', call: 'real_text(ratio)' },
  pascal: { name: 'RealText', call: 'RealText(Ratio)' },
  ada: { name: 'Real_Text', call: 'Real_Text (Ratio)' },
  lean: { name: 'realText', call: 'realText ratio' },
};
const program = 'let ratio = 98.6;\nratio = ratio / 3;\nconsole.log(ratio);\n';

describe('binary64 output in C and Objective-C', () => {
  it('uses a separate text result for each real and reads the output back', () => {
    const source =
      'const first = 17.828125;\nconst second = 0.1 + 0.2;\nconsole.log(`${first} / ${second}`);\nconst pair = `${second} / ${first}`;\nconsole.log(pair);\n';
    for (const target of ['c', 'objc']) {
      const written = write(source, target);
      expect(written).toContain(
        'printf("%s / %s\\n", ut_real_text(first).text, ut_real_text(second).text);'
      );
      expect(written).toContain(
        'ut_text("%s / %s", ut_real_text(second).text, ut_real_text(first).text)'
      );
      expect(read(written, target)).toBe(read(source, 'javascript'));
      const invalid = written.replace(
        'ut_real_text(first).text',
        'ut_real_text(first)'
      );
      expect(() => read(invalid, target)).toThrow(
        'Real printing routine is redefined or used outside a printed text'
      );
    }
  });
});

describe('a printed real in Fortran, Pascal, Ada and Lean', () => {
  it('escapes literal opening braces after backslashes in Lean interpolation', () => {
    const source = readFileSync('examples/printing/lean-braces.js', 'utf8');
    const lean = write(source, 'lean');
    expect(lean).toContain(
      String.raw`s!"\{a} \\\{b} \\\\\{c} \"quoted\" {realText ratio}"`
    );
    expect(read(lean, 'lean')).toBe(source);
  });

  it('writes the committed translations of the sample programs', () => {
    const translations = expectedRealTranslations();
    expect(translations.length).toBe(16);
    for (const { path, text } of translations) {
      expect([path, readFileSync(path, 'utf8') === text]).toEqual([path, true]);
    }
  });

  it('reads a translation back without the routine', () => {
    for (const {
      path,
      target,
      program: sample,
    } of expectedRealTranslations()) {
      const written = readFileSync(path, 'utf8');
      // Written again in its own language, the text is the same text.
      expect([
        path,
        translator.translate(written, target, target) === written,
      ]).toEqual([path, true]);
      // Read back, it is the JavaScript program: no call of the routine left.
      expect([path, read(written, target)]).toEqual([
        path,
        read(readFileSync(sample, 'utf8'), 'javascript'),
      ]);
    }
  });

  it('prints a real through the routine and an integer as it is', () => {
    for (const target of realPrintingTargets) {
      const { name, call } = routine[target];
      const written = write(program, target);
      expect([target, written.includes(call)]).toEqual([target, true]);
      expect([target, written.split(`function ${name}`).length]).toEqual([
        target,
        target === 'lean' ? 1 : target === 'fortran' ? 3 : 2,
      ]);
      const whole = write('const count = 3;\nconsole.log(count);\n', target);
      expect([target, whole.includes(name)]).toEqual([target, false]);
    }
    expect(write(program, 'lean')).toContain(
      'def realText (number : Float) : String := Id.run do'
    );
  });

  it('prints a real inside a text and beside other values through it', () => {
    const source =
      'const ratio = 98.6;\nconst count = 3;\nconsole.log(`ratio ${ratio} of ${count}`);\nconsole.log(ratio, count);\n';
    expect(write(source, 'fortran')).toContain(
      "print '(*(g0))', 'ratio ', real_text(ratio), ' of ', count"
    );
    expect(write(source, 'pascal')).toContain(
      "WriteLn('ratio ', RealText(Ratio), ' of ', Count);"
    );
    expect(write(source, 'ada')).toContain('Real_Text (Ratio)');
    expect(write(source, 'lean')).toContain('{realText ratio}');
    for (const target of realPrintingTargets) {
      expect([target, read(write(source, target), target)]).toEqual([
        target,
        read(write(source, 'python'), 'python'),
      ]);
    }
  });

  it('writes the routine when a function alone prints a real', () => {
    const source =
      'function show(value) {\n  console.log(value / 4.0);\n}\nshow(98.6);\n';
    for (const target of realPrintingTargets) {
      const { name } = routine[target];
      const written = write(source, target);
      expect([target, written.split(`function ${name}`).length]).toEqual([
        target,
        target === 'lean' ? 1 : target === 'fortran' ? 3 : 2,
      ]);
      expect([target, written.includes(`def ${name} `)]).toEqual([
        target,
        target === 'lean',
      ]);
    }
  });

  it('names the routine as no name of the program is written', () => {
    const source =
      'function realText(number) {\n  return number / 4.0;\n}\nconsole.log(realText(2.5));\n';
    const expected = {
      fortran: 'real_text2(real_text(2.5d0))',
      pascal: 'RealText2(RealText(2.5))',
      ada: 'Real_Text2 (Real_Text (2.5))',
      lean: 'realText2 (realText 2.5)',
    };
    for (const target of realPrintingTargets) {
      const written = write(source, target);
      expect([target, written.includes(expected[target])]).toEqual([
        target,
        true,
      ]);
      // The target lays the function out with a blank line after it.
      expect([target, read(written, target).replace('}\n\n', '}\n')]).toEqual([
        target,
        read(source, 'javascript'),
      ]);
    }
  });
});

describe('the routine of a printed real, read back', () => {
  it('refuses the routine outside a printed text', () => {
    const misuse = {
      fortran: [
        '    ratio = ratio / 3\n',
        '    ratio = len(real_text(ratio))\n',
      ],
      pascal: [
        '    Ratio := Ratio / 3;\n',
        '    Ratio := Length(RealText(Ratio));\n',
      ],
      ada: [
        '    Ratio := Ratio / 3.0;\n',
        '    Ratio := Long_Float (Length (Real_Text (Ratio)));\n',
      ],
      lean: ['  ratio := ratio / 3.0\n', '  let shown := realText ratio\n'],
    };
    for (const target of realPrintingTargets) {
      const written = write(program, target);
      const [line, changed] = misuse[target];
      expect([target, written.includes(line)]).toEqual([target, true]);
      expect(() => read(written.replace(line, changed), target)).toThrow(
        'Real printing routine is redefined or used outside a printed text'
      );
    }
  });

  it('reads the call in any case where the language does not tell case', () => {
    for (const target of ['fortran', 'pascal', 'ada']) {
      const { call } = routine[target];
      const written = write(program, target);
      const shouted = written.replace(call, call.toUpperCase());
      expect([target, shouted === written]).toEqual([target, false]);
      expect([target, read(shouted, target)]).toEqual([
        target,
        // Ada promotes the divisor to a real literal in the assignment.
        target === 'ada'
          ? 'let ratio = 98.6;\nratio /= 3.0;\nconsole.log(RATIO);\n'
          : 'let ratio = 98.6;\nratio /= 3;\nconsole.log(RATIO);\n',
      ]);
    }
  });

  it('reads the exponent Fortran writes for a double precision real', () => {
    const fortran = [
      'program main',
      '    implicit none',
      '    real(8) :: ratio',
      '',
      '    ratio = 1.5d-7',
      '    print *, ratio * 2d0',
      'end program main',
      '',
    ].join('\n');
    const back = read(fortran, 'fortran');
    expect(back).toContain('1.5e-7');
    expect(back).toContain('ratio * 2');
    // The real it read is printed through the routine again.
    expect(translator.translate(fortran, 'fortran', 'fortran')).toContain(
      'real_text(ratio * 2.0d0)'
    );
  });

  it('reads a Lean Float as a real', () => {
    const lean = [
      'def half (value : Float) : Float := Id.run do',
      '  return value / 2.0',
      '',
      'def main : IO Unit := do',
      '  IO.println (half 7.5)',
      '',
    ].join('\n');
    expect(translator.translate(lean, 'lean', 'lean')).toContain(
      'IO.println (realText (half 7.5))'
    );
  });

  it('uses Ada 2022 aggregates and reads the previous real printer', () => {
    const written = write(program, 'ada');
    const previous = written.replace("[others => '0']", "(others => '0')");
    expect(previous).not.toBe(written);
    expect(read(previous, 'ada')).toBe(read(written, 'ada'));
  });

  it('writes a real literal Ada reads as a real', () => {
    const ada = write('console.log(1e21);\nconsole.log(-40.0);\n', 'ada');
    expect(ada).toContain('Real_Text (1.0e+21)');
    expect(ada).toContain('Real_Text (-40.0)');
  });

  it('no longer declines the sample program with reals', () => {
    const temperature = readFileSync(
      'examples/programs/temperature-conversion.js',
      'utf8'
    );
    for (const target of realPrintingTargets) {
      expect([
        target,
        translator.unsupportedConcepts(temperature, 'javascript', target),
      ]).toEqual([target, []]);
    }
  });
});

describe('C++ real output', () => {
  it('round-trips reals in streams and leaves whole numbers alone', () => {
    const source =
      'const ratio = 17.828125;\nconst count = 3;\nconsole.log(`ratio ${ratio} of ${count}`);\n';
    const written = write(source, 'cpp');
    expect(written).toContain(
      'std::cout << "ratio " << ut_real_text(ratio) << " of " << count << std::endl;'
    );
    expect(read(written, 'cpp')).toEqual(read(source, 'javascript'));
    expect(translator.translate(written, 'cpp', 'cpp')).toEqual(written);
    expect(write('console.log(3);\n', 'cpp')).not.toContain('ut_real_text');
  });

  it('reserves the generated routine for standard output', () => {
    const written = write(program, 'cpp');
    expect(written).toContain('std::cout << ut_real_text(ratio)');
    expect(() =>
      read(written.replace('std::cout <<', 'sink <<'), 'cpp')
    ).toThrow(
      'Real printing routine is redefined or used outside a printed text'
    );
  });
});

describe('D binary64 output', () => {
  const source = [
    'let total = 0.1;',
    'total = total + 0.2;',
    'console.log(total);',
    'console.log((1.0e16 + 1.0) - 1.0e16);',
    'console.log(0.1 + 0.2 === 0.3);',
  ].join('\n');

  it('round-trips real operands and prints reals as shortest decimals', () => {
    const written = write(source, 'd');
    expect(written).toContain('total = total + ut_binary64(0.2);');
    expect(written).toContain('ut_real_text(total)');
    expect(written).toContain('ut_binary64(ut_binary64(10000000000000000.0)');
    expect(read(written, 'd')).toEqual(read(source, 'javascript'));
  });

  it('keeps a program function whose name resembles the runtime routine', () => {
    const collision = `function utBinary64(value) { return value * 2.0; }
${source}
console.log(utBinary64(total));`;
    const written = write(collision, 'd');
    expect(written).toContain('static double ut_binary642(double value)');
    expect(read(written, 'd')).toContain('function utBinary64(value)');
    expect(read(written, 'd')).toContain('console.log(utBinary64(total));');
  });
});

describe('R real output', () => {
  const source =
    'const ratio = 17.828125;\nconst count = 3;\nconsole.log(`ratio ${ratio} of ${count}`);\n';

  it('round-trips reals in cat calls with text and integers', () => {
    const written = write(source, 'r');
    expect(written).toContain(
      'cat("ratio ", ut_real_text(ratio), " of ", ut_integer_text(count), "\\n", sep = "")'
    );
    expect(read(written, 'r')).toEqual(read(source, 'javascript'));
    expect(write('console.log(3);\n', 'r')).not.toContain('ut_real_text');
  });

  it('preserves a user function that shares the formatter name', () => {
    const collision = `function utRealText(value) { return value * 2.0; }
${source}
console.log(utRealText(ratio));`;
    const written = write(collision, 'r');
    expect(written).toContain('ut_real_text2 <- function(value)');
    expect(read(written, 'r')).toEqual(read(collision, 'javascript'));
  });
});
