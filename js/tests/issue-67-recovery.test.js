import { describe, expect, it } from 'test-anywhere';
import { detectLanguage, translatePartial } from '../src/index.js';

describe('editing incomplete programs', () => {
  it('recognizes browser drawing calls', () => {
    const source = 'canvas.getContext("2d").fillRect(1,2,3,4);';
    expect(detectLanguage(source)[0].id).toBe('javascript');
  });

  it('keeps empty input empty', () => {
    const result = translatePartial('', 'javascript', 'perl');
    expect(result.text).toBe('');
    expect(result.complete).toBe(true);
    expect(result.lineMap).toEqual([]);
  });

  it('recognizes the source and preserves a missing operand both ways', () => {
    const source = 'console.log(1 + );';
    expect(detectLanguage(source)[0].id).toBe('javascript');
    const result = translatePartial(source, 'javascript', 'python');
    expect(result.text.trim()).toBe('print(1 + )');
    expect(result.recoveredProgram.main.statements[0].value.right).toEqual({
      kind: 'Missing',
    });
    expect(result.errors).toEqual([]);
    expect(
      translatePartial(result.text, 'python', 'javascript').text.trim()
    ).toBe(source);
  });

  it('preserves a missing closing delimiter and leaves quoted operators alone', () => {
    const source = 'console.log(1 +';
    expect(detectLanguage(source)[0].id).toBe('javascript');
    const result = translatePartial(source, 'javascript', 'python');
    expect(result.text.trim()).toBe('print(1 +');
    expect(
      translatePartial(result.text, 'python', 'javascript').text.trim()
    ).toBe(source);
    expect(
      translatePartial(
        'console.log("hi + )"); console.log(1 + );',
        'javascript',
        'python'
      ).text.trim()
    ).toBe('print("hi + )")\nprint(1 + )');
  });

  it('recovers a damaged statement inside braces even without indentation', () => {
    const source = 'if (a) {\n$%#%#%W%\nconsole.log(1);\n}';
    expect(detectLanguage(source)[0].id).toBe('javascript');
    const result = translatePartial(source, 'javascript', 'python');
    expect(result.errors.map(({ line }) => line)).toEqual([2]);
    expect(result.text.trim()).toBe(
      'if a:\n    # UNTRANSLATED #  $%#%#%W%\n    print(1)'
    );
  });

  it('keeps an operand hole alongside an unrelated top-level error', () => {
    const source = 'console.log(1 + );\n$%#%#%W%\nconsole.log(2);';
    const result = translatePartial(source, 'javascript', 'python');
    expect(result.errors.map(({ line }) => line)).toEqual([2]);
    expect(result.text.trim()).toBe(
      'print(1 + )\n# UNTRANSLATED #  $%#%#%W%\nprint(2)'
    );
    expect(result.readLines).toBe(2);
  });

  it('keeps Windows line endings when an open call ends at the operator', () => {
    const source = 'console.log(1 +\r\n';
    expect(detectLanguage(source)[0].id).toBe('javascript');
    expect(translatePartial(source, 'javascript', 'python').text).toBe(
      'print(1 +\r\n'
    );
  });

  it('preserves both branches and the enclosing loop', () => {
    const source = `for (let year = 1896; year < 1913; year++) {
    if (year % 4 === 0) {
        console.log(year);
        $%#%#%W%
    } else {
        console.log(0);
    }
}`;
    const result = translatePartial(source, 'javascript', 'perl');
    expect(result.errors.map(({ line }) => line)).toEqual([4]);
    expect(result.readLines).toBe(7);
    expect(result.text).toContain('for my $year');
    expect(result.text).toContain('# UNTRANSLATED #  $%#%#%W%\n    } else {');
    expect(result.text).toContain('print(0');
    expect(JSON.stringify(result.recoveredProgram)).toContain(
      'UNTRANSLATED $%#%#%W%'
    );
    const target = result.text
      .split('\n')
      .findIndex((line) => line.includes('UNTRANSLATED'));
    expect(result.lineMap.some(([a, b]) => a === 3 && b === target)).toBe(true);
  });
});
