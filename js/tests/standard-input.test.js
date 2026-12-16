import { describe, expect, it } from 'test-anywhere';
import { createTranslator } from '../src/index.js';
import { meaningDifference } from '../src/meta/tree.js';
import { termsOf } from '../src/meta/ontology.js';

const translator = createTranslator();
const source = `import { readLine } from './common-library.mjs';

const first = readLine();
const second = readLine();
console.log(first);
console.log(second);
`;
const expected = translator.toMeta(source, 'javascript');
const targets = [
  'php',
  'php@5',
  'python@2',
  'cpp',
  'java',
  'java@1.4',
  'csharp',
  'csharp@5',
  'dart',
  'd',
  'nim',
  'julia',
  'go',
  'kotlin',
  'swift',
  'scala',
  'scala@2.9',
  'groovy',
  'vb',
  'perl',
];

describe('common-library standard input', () => {
  for (const target of targets) {
    it(`recovers each ordered read in ${target}`, () => {
      const output = translator.translate(source, 'javascript', target);
      const back = translator.toMeta(output, target);
      expect(termsOf(back).has('standard-input')).toBe(true);
      expect(meaningDifference(expected, back)).toBe(undefined);
      const textFile = source
        .replaceAll('readLine()', 'readFile("input")')
        .replace('readLine', 'readFile');
      expect(() =>
        translator.translate(textFile, 'javascript', target)
      ).toThrow('file');
    });
  }
  it('distinguishes local and unbound names from library calls', () => {
    for (const [target, program] of [
      ['php', '<?php\necho utReadLine(), "\\n";'],
      ['cpp', 'int main() { std::cout << read_line() << "\\n"; return 0; }'],
      [
        'java',
        'import example.CommonLibrary;\nclass Main { public static void main(String[] args) { System.out.println(CommonLibrary.readLine()); } }',
      ],
      [
        'csharp',
        'class Program { static void Main() { System.Console.WriteLine(CommonLibrary.ReadLine()); } }',
      ],
    ]) {
      expect(
        termsOf(translator.toMeta(program, target)).has('standard-input')
      ).toBe(false);
    }
  });
});

describe('integer results accumulated from text', () => {
  const fold = `function fold(line) {
  let value = 0;
  for (let i = 0; i < line.length; i += 1) {
    value = value * 10 + 3;
  }
  return value;
}
const answer = fold('abcdefghij');
`;
  it('keeps 3333333333 wide from the update through the print', () => {
    const program = `${fold}console.log(answer);\n`;
    const meta = translator.toMeta(program, 'javascript');
    for (const [target, binding] of [
      ['cpp', 'long long answer'],
      ['java', 'long answer'],
      ['java@1.4', 'long answer'],
      ['csharp', 'long answer'],
      ['csharp@5', 'long answer'],
      ['kotlin', 'val answer: Long'],
    ]) {
      const out = translator.translate(program, 'javascript', target);
      expect(out.includes(binding)).toBe(true);
      expect(meaningDifference(meta, translator.toMeta(out, target))).toBe(
        undefined
      );
    }
  });

  it('leaves index uses compatible with native arrays', () => {
    const program = `${fold.replace(
      'abcdefghij',
      'a'
    )}const items = [1, 2, 3, 4];\nconsole.log(items[answer]);\n`;
    const out = translator.translate(program, 'javascript', 'java');
    expect(out.includes('int answer = fold(')).toBe(true);
    expect(out.includes('int fold(')).toBe(true);
  });
});
