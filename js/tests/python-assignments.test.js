import { describe, expect, it } from 'test-anywhere';
import { checkEquivalence, createTranslator } from '../src/index.js';

const translator = createTranslator();
const translate = (source) =>
  translator.translate(source, 'python', 'javascript');

describe('Python multiple assignment', () => {
  it('captures both old values before advancing Fibonacci', () => {
    expect(translate('a,b=0,1\na,b=b,a+b')).toBe(
      'const utAssignment0 = 0;\nconst utAssignment2 = 1;\nlet a = utAssignment0;\nlet b = utAssignment2;\nconst utAssignment8 = b;\nconst utAssignment10 = a + b;\na = utAssignment8;\nb = utAssignment10;\n'
    );
  });

  it('rebinds existing names in a one-line suite', () => {
    expect(translate('a=1\nb=2\nif True: a,b=b,a')).toBe(
      'let a = 1;\nlet b = 2;\nif (true) {\n    const utAssignment11 = b;\n    const utAssignment13 = a;\n    a = utAssignment11;\n    b = utAssignment13;\n}\n'
    );
  });

  it('preserves call order and avoids name collisions', () => {
    expect(translate('a,b = first(), second()\nut_assignment_0 = 5')).toBe(
      'const utAssignment0Guard1 = first();\nconst utAssignment2 = second();\nconst a = utAssignment0Guard1;\nconst b = utAssignment2;\nconst utAssignment0 = 5;\n'
    );
  });

  it('rejects unsupported unpacking and invalid or conflicting targets', () => {
    for (const source of [
      'a,b = pair()',
      'a,b = 1,2,3',
      'a,b = 1,',
      'a,*b = 1,2',
      'a,b[0] = 1,2',
      'a,b.x = 1,2',
      'a,a = 1,2',
      'newName,new_name = 1,2',
      'a,True = 1,2',
      'a,__debug__ = 1,2',
      'a,b = c = 1,2',
    ]) {
      expect(() => translator.toMeta(source, 'python')).toThrow();
    }
  });
});

describe('Python locals shared by branches', () => {
  const source = `def pick(i):
    if i == 1:
        result = 21
    if i == 2:
        result = 17
    result = result + 1
    return result
print(pick(1))
print(pick(2))
`;
  for (const to of ['go', 'rust']) {
    it(`keeps an unbound local empty until an assignment in ${to}`, () => {
      const check = (translation) =>
        checkEquivalence(translator, {
          source,
          from: 'python',
          to,
          translation,
        });
      const { translation, equivalent } = check();
      expect(equivalent).toBe(true);
      expect(translation).toContain(
        to === 'go' ? 'result := []int{}' : 'let mut result: Vec<i64> = vec![];'
      );
      expect(translation).toContain('return result[0]');
      expect(check(translation.replace('21', '20')).equivalent).toBe(false);
      expect(
        check(translation.replace('result[0]', 'result[1]')).equivalent
      ).toBe(false);
    });
    it(`leaves separate scratch variables and declared outer writes alone in ${to}`, () => {
      const program =
        'total = 0\nwhile total < 2:\n    x = total + 1\n    total = x\nwhile total < 3:\n    x = total + 1\n    total = x\nprint(total)\n';
      expect(translator.translate(program, 'python', to)).not.toContain('[0]');
    });
  }
});

describe('Python conditional returns', () => {
  it('calls the test and selects one function', () => {
    const source = 'def pick(): return first() if check() else second()';
    expect(translate(source)).toBe(
      'function pick() {\n    if (check()) {\n        return first();\n    } else {\n        return second();\n    }\n}\n'
    );
  });

  it('associates nested alternatives to the right, with or without parentheses', () => {
    const explicit =
      'def sign(x):\n    if x > 0: return 1\n    elif x < 0: return -1\n    else: return 0';
    for (const expression of [
      '1 if x > 0 else -1 if x < 0 else 0',
      '(1 if x > 0 else (-1 if x < 0 else 0))',
    ]) {
      expect(translate(`def sign(x): return ${expression}`)).toBe(
        translate(explicit)
      );
    }
  });

  it('rejects missing operands and keeps lambda bodies out of the enclosing return', () => {
    for (const expression of [
      'x if ok',
      'x if else y',
      'x if ok else',
      'if ok else y',
      'lambda: x if ok else y',
      'x if a if b else c else y',
    ]) {
      expect(() =>
        translator.toMeta(`def f(): return ${expression}`, 'python')
      ).toThrow();
    }
  });
});

it('preserves Python conditional returns and detects a changed branch', () => {
  const source =
    'def sign(x): return 1 if x > 0 else -1 if x < 0 else 0\nprint(sign(7))';
  for (const to of ['go', 'rust', 'javascript']) {
    const check = (translation) =>
      checkEquivalence(translator, {
        source,
        from: 'python',
        to,
        translation,
      });
    const report = check();
    expect(report.equivalent).toBe(true);
    expect(
      check(report.translation.replace('return -1', 'return -2')).equivalent
    ).toBe(false);
  }
});
