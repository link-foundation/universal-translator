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
