import { describe, expect, it } from 'test-anywhere';
import { readFileSync } from 'node:fs';
import { createTranslator, machineTargetIds } from '../src/index.js';
import { naturalLanguageIds } from '../src/natural/catalog.js';
import { captureEmission } from '../src/translation/emission-map.js';

const translator = createTranslator();
const targetOptions = { fragment: true, layout: 'target' };
const java = `class Main {
    static int fib(int n) {
        return n;
    }
    public static void main(String[] args) {
        System.out.println(fib(5));
    }
}
`;

it('maps every accepted partial fragment back to its original lines', () => {
  const source = [
    'const first = 5;',
    'console.log(first + 2);',
    'const broken = ;',
    'const second = 9;',
    'console.log(second * 3);',
    '',
  ].join('\n');
  for (const target of ['python', 'bash', 'english', 'russian']) {
    const result = translator.translatePartial(source, 'javascript', target, {
      layout: 'target',
    });
    expect(result.complete).toBe(false);
    const lines = result.text.split('\n');
    for (const [line, statement] of [
      [1, 'console.log(first + 2);'],
      [4, 'console.log(second * 3);'],
    ]) {
      const expected = translator
        .translateFragment(statement, 'javascript', target)
        .trim();
      const mapped =
        result.lineMap
          ?.filter(([from]) => from === line)
          .map(([, to]) => lines[to].trim()) ?? [];
      expect({ target, line, mapped }).toEqual({
        target,
        line,
        mapped: [expected],
      });
    }
    expect(
      result.lineMap.some(
        ([from, to]) => from === 2 && lines[to].includes('const broken = ;')
      )
    ).toBe(true);
  }
});

it('maps prose that a custom translator splits across output lines', () => {
  const result = translator.translatePartial(
    'Fly to the moon.\n',
    'english',
    'russian',
    {
      translateComment: () => 'Первая строка.\nВторая строка.\n',
    }
  );
  expect(result.complete).toBe(true);
  expect(result.prose).toEqual([{ line: 1, endLine: 1 }]);
  expect(result.lineMap).toEqual([
    [0, 0],
    [0, 1],
  ]);
});

it('maps independent statements to their full expansion in every machine target', () => {
  const source = 'const value = 5;\nconsole.log(value + 2);\n';
  for (const target of machineTargetIds) {
    const result = translator.translatePartial(source, 'javascript', target, {
      layout: 'target',
    });
    expect(result.complete).toBe(true);
    const declaration = result.lineMap
      .filter(([line]) => line === 0)
      .map(([, line]) => line);
    const print = result.lineMap
      .filter(([line]) => line === 1)
      .map(([, line]) => line);
    // LLVM folds the literal into its store instruction.
    expect(declaration.length >= (target === 'llvm' ? 1 : 2)).toBe(true);
    expect(print.length >= 3).toBe(true);
    expect(declaration.some((line) => print.includes(line))).toBe(false);
    const lines = result.text.split('\n');
    expect(declaration.every((line) => lines[line]?.trim())).toBe(true);
    expect(print.every((line) => lines[line]?.trim())).toBe(true);
    expect(result.text).toBe(
      translator.translate(source, 'javascript', target)
    );
    const restored = translator.translatePartial(
      result.text,
      target,
      'python',
      {
        layout: 'target',
      }
    );
    expect(restored.complete).toBe(true);
    expect(restored.text).toBe('value = 5\nprint(value + 2)\n');
    expect(
      result.lineMap.every(([from, to]) =>
        restored.lineMap.some(
          ([before, after]) => before === to && after === from
        )
      )
    ).toBe(true);
  }
});

it('keeps nested array instructions with their literal when a stack slot is reused', () => {
  const source = 'const a = [[11, 12], [21, 22]];\nconst b = [31, 32];\n';
  const options = { layout: 'target' };
  const machine = translator.translatePartial(
    source,
    'javascript',
    'arm64',
    options
  );
  expect(machine.complete).toBe(true);
  const restored = translator.translatePartial(
    machine.text,
    'arm64',
    'javascript',
    options
  );
  expect(restored.complete).toBe(true);
  expect(restored.text).toBe(source);
  expect(restored.lineMap.slice(0, 2)).toEqual([
    [9, 0],
    [10, 1],
  ]);
  expect(restored.lineMap).toEqual(
    // Stack declarations precede either initializer. After transposing,
    // order the expected pairs by the new source line like the reverse map.
    machine.lineMap
      .map(([statement, instruction]) => [instruction, statement])
      .sort(([a, b], [c, d]) => a - c || b - d)
  );
});

it('retains ownership through machine arrays, conditions, loops and interpolated calls', () => {
  const source = readFileSync(
    'examples/translation/machine-mapping.js',
    'utf8'
  );
  const direct = translator.translatePartial(source, 'javascript', 'python', {
    layout: 'target',
  });
  for (const target of machineTargetIds) {
    const machine = translator.translatePartial(source, 'javascript', target, {
      layout: 'target',
    });
    const restored = translator.translatePartial(
      machine.text,
      target,
      'python',
      { layout: 'target' }
    );
    expect(machine.complete && restored.complete).toBe(true);
    // Machine programs insert a separator between functions and main.
    const content = (text) =>
      text
        .split('\n')
        .filter((line) => line.trim())
        .join('\n');
    expect(content(restored.text)).toBe(content(direct.text));
    const directLines = direct.text.split('\n');
    const restoredLines = restored.text.split('\n');
    const missing = machine.lineMap.filter(([from, instruction]) => {
      const expected = direct.lineMap
        .filter(([line]) => line === from)
        .map(([, line]) => directLines[line].trim());
      return !restored.lineMap.some(
        ([line, mapped]) =>
          line === instruction &&
          expected.includes(restoredLines[mapped].trim())
      );
    });
    expect({ target, missing }).toEqual({ target, missing: [] });
  }
});

describe('semantic many-to-many line mapping', () => {
  it('maps the complete Fibonacci interpolation reported in issue 16', () => {
    const source = readFileSync('examples/translation/mapping.java', 'utf8');
    const bash = translator.translatePartial(
      source,
      'java',
      'bash',
      targetOptions
    );
    const print = source
      .split('\n')
      .findIndex((line) => line.includes('System.out.println'));
    const lines = bash.text.split('\n');
    const call = lines.findIndex(
      (line) => line.trim() === 'fibonacci "$index"'
    );
    const echo = lines.findIndex((line) =>
      line.includes('echo "fibonacci($index) = $REPLY"')
    );
    expect(call >= 0 && echo >= 0).toBe(true);
    expect(bash.lineMap.filter(([line]) => line === print)).toEqual([
      [print, call],
      [print, echo],
    ]);
    const restored = translator.translatePartial(
      bash.text,
      'bash',
      'java',
      targetOptions
    );
    const target = restored.text
      .split('\n')
      .findIndex((line) => line.includes('System.out.println'));
    expect(
      restored.lineMap.filter(([line]) => line === call || line === echo)
    ).toEqual([
      [call, target],
      [echo, target],
    ]);
  });

  it('maps a Java print to both the Bash command and its echo, and back', () => {
    const bash = translator.translatePartial(
      java,
      'java',
      'bash',
      targetOptions
    );
    expect(bash.complete).toBe(true);
    const lines = bash.text.split('\n');
    const call = lines.indexOf('fib 5');
    const echo = lines.indexOf('echo "$REPLY"');
    expect(call >= 0 && echo > call).toBe(true);
    expect(bash.lineMap.filter(([source]) => source === 5)).toEqual([
      [5, call],
      [5, echo],
    ]);
    const restored = translator.translatePartial(
      bash.text,
      'bash',
      'java',
      targetOptions
    );
    const print = restored.text
      .split('\n')
      .findIndex((line) => line.includes('System.out.println'));
    expect(
      restored.lineMap.filter(([source]) => source === call || source === echo)
    ).toEqual([
      [call, print],
      [echo, print],
    ]);
  });

  it('maps translated sentences in every controlled natural language in both directions', () => {
    const source = 'const x = 1;\nconsole.log(x + 2);\n';
    for (const id of naturalLanguageIds()) {
      const natural = translator.translatePartial(
        source,
        'javascript',
        id,
        targetOptions
      );
      expect(natural.complete).toBe(true);
      expect(natural.lineMap).toEqual([
        [0, 0],
        [1, 1],
      ]);
      const python = translator.translatePartial(
        natural.text,
        id,
        'python',
        targetOptions
      );
      expect(python.text).toBe('x = 1\nprint(x + 2)\n');
      expect(python.lineMap).toEqual([
        [0, 0],
        [1, 1],
      ]);
    }
  });

  it('preserves origin metadata through output style and fragment wrappers', () => {
    const source = '\n\nconst x = 1; console.log(x);\n';
    const result = translator.translatePartial(
      source,
      'javascript',
      'python',
      targetOptions
    );
    expect(result.text).toBe('x = 1\nprint(x)\n');
    expect(result.lineMap).toEqual([
      [2, 0],
      [2, 1],
    ]);
    const statement = translator.translatePartial(
      'return 1;\n',
      'c',
      'russian',
      targetOptions
    );
    expect(statement.complete).toBe(true);
    expect(statement.lineMap).toEqual([[0, 0]]);
  });

  it('restores the capture context after failure and reentrant translations', () => {
    expect(() =>
      captureEmission(() => {
        throw new Error('probe');
      })
    ).toThrow('probe');
    const outer = captureEmission(() => {
      translator.translatePartial('console.log(9);\n', 'javascript', 'python');
      return translator.translatePartial(
        'console.log(8);\n',
        'javascript',
        'russian'
      );
    });
    expect(outer.emissions).toEqual([]);
    expect(outer.result.lineMap).toEqual([[0, 0]]);
    expect(
      translator.toMeta('console.log(1);', 'javascript').main.statements[0]
    ).toEqual({
      kind: 'Print',
      value: { kind: 'Number', value: 1, type: 'integer' },
      newline: true,
    });
  });
});

it('maps repeated SQL recovery comments to their original byte ranges', () => {
  const source = 'console.log(17);\r\nconst broken = ;\r\n'.repeat(2);
  const result = translator.translatePartial(source, 'javascript', 'sql', {
    layout: 'target',
  });
  expect(result.complete).toBe(false);
  expect(result.lineMap).toEqual([
    [0, 0],
    [1, 1],
    [2, 2],
    [3, 3],
  ]);
  const original = Buffer.from(source);
  const output = Buffer.from(result.text);
  const notes = result.regionMap.filter(({ target }) =>
    output
      .subarray(target.start, target.end)
      .toString()
      .includes('const broken = ;')
  );
  expect(notes.map(({ source }) => source.start)).toEqual([18, 54]);
  for (const { source: range } of notes) {
    expect(original.subarray(range.start, range.end).toString()).toBe(
      'const broken = ;'
    );
  }
});

it('keeps equal arguments, chained operands and interpolated fields distinct in every registered profile', () => {
  const source =
    'function delta(a, b) { return a - b; }\nconst alpha = 17;\nconsole.log(delta(alpha, alpha));\nconsole.log(alpha - alpha + alpha - alpha);\nconsole.log(`a=${alpha}, b=${alpha}, diff=${alpha - alpha}`);\n';
  const references = (text) =>
    [...text.matchAll(/alpha/gu)].slice(1).map((match) => match.index);
  const options = { layout: 'target' };
  const profiles = [
    ...translator.languages(),
    ...translator.naturalLanguages(),
  ].flatMap(({ id, versions = [] }) => [
    id,
    ...versions.map(({ version }) => `${id}@${version}`),
  ]);
  for (const language of profiles) {
    const forward = translator.translatePartial(
      source,
      'javascript',
      language,
      options
    );
    const back = translator.translatePartial(
      forward.text,
      language,
      'javascript',
      options
    );
    const actual = references(back.text);
    expect(actual.length).toBe(10);
    for (const [index, start] of references(source).entries()) {
      const expanded = forward.regionMap.filter(
        (p) => p.source.start === start && p.source.end === start + 5
      );
      const matches = back.regionMap.filter(
        (p) =>
          actual.includes(p.target.start) &&
          p.target.end === p.target.start + 5 &&
          expanded.some(
            (q) =>
              p.source.start === q.target.start && p.source.end === q.target.end
          )
      );
      expect([...new Set(matches.map((p) => p.target.start))]).toEqual([
        actual[index],
      ]);
    }
  }
});

it('tracks indented natural expressions after Unicode and CRLF in bytes', () => {
  const source =
    'Если истина, сделать это:\r\n  Написать «😀猫» и закончить строку.\r\n  Написать 19 плюс 19 и закончить строку.\r\n';
  const result = translator.translatePartial(source, 'russian', 'javascript', {
    layout: 'target',
  });
  const occurrences = (text) => {
    const bytes = Buffer.from(text);
    return [bytes.indexOf('19'), bytes.lastIndexOf('19')];
  };
  const targets = occurrences(result.text);
  expect(targets[0] < targets[1]).toBe(true);
  for (const [index, start] of occurrences(source).entries()) {
    const pairs = result.regionMap.filter(
      (p) => p.source.start === start && p.source.end === start + 2
    );
    expect(pairs.map((p) => p.target)).toEqual([
      { start: targets[index], end: targets[index] + 2 },
    ]);
  }
});

it('keeps generated integer helpers out of lexical fallback mappings', () => {
  const partial =
    'console.log(17);\r\nconst broken = ;\r\nconsole.log(17);\r\n';
  const authored =
    'function ut_integer_text(value) {\n  return value;\n}\nconsole.log(ut_integer_text(17));\n';
  for (const target of ['r', 'lua@5.1']) {
    const result = translator.translatePartial(partial, 'javascript', target, {
      layout: 'target',
    });
    expect(result.complete).toBe(false);
    expect(result.lineMap).toEqual([
      [0, 6],
      [1, 7],
      [2, 8],
    ]);
    const normal = translator.translatePartial(authored, 'javascript', target);
    expect(normal.complete).toBe(true);
    const lines = normal.text.split('\n');
    expect(lines[0].includes('ut_integer_text2')).toBe(true);
    expect(normal.lineMap.every(([, row]) => row >= 6)).toBe(true);
    expect(normal.lineMap.some(([a, b]) => a === 0 && b === 6)).toBe(true);
    expect(normal.lineMap.some(([a, b]) => a === 1 && b === 7)).toBe(true);
  }
});
