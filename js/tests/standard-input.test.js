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
const textFile = source
  .replaceAll('readLine()', 'readFile("input")')
  .replace('readLine', 'readFile');
const fileMeta = translator.toMeta(textFile, 'javascript');
const targets = [
  'bash',
  'matlab',
  'gml',
  'zig',
  'php',
  'php@5',
  'python@2',
  'javascript@es5',
  'c',
  'objc',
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
  'swift@1',
  'scala',
  'scala@2.9',
  'groovy',
  'vb',
  'perl',
  'fortran',
  'pascal',
  'ada',
  'r',
];

describe('common-library standard input', () => {
  for (const target of targets) {
    it(`recovers each ordered read in ${target}`, () => {
      const output = translator.translate(source, 'javascript', target);
      const back = translator.toMeta(output, target);
      expect(termsOf(back).has('standard-input')).toBe(true);
      expect(meaningDifference(expected, back)).toBe(undefined);
      const written = translator.translate(textFile, 'javascript', target);
      const recovered = translator.toMeta(written, target);
      expect(termsOf(recovered).has('file-io')).toBe(true);
      expect(termsOf(recovered).has('standard-input')).toBe(false);
      expect(meaningDifference(fileMeta, recovered)).toBe(undefined);
    });
  }
  it('preserves local variables that would overwrite the ES5 loader or receiver', () => {
    const names = source
      .replaceAll('first', 'require')
      .replaceAll('second', 'utCommon');
    const output = translator.translate(names, 'javascript', 'javascript@es5');
    expect(output).toContain('var require_ = utCommon.readLine();');
    expect(output).toContain('var utCommon_ = utCommon.readLine();');
    expect(
      meaningDifference(
        translator.toMeta(names, 'javascript'),
        translator.toMeta(output, 'javascript@es5')
      )
    ).toBe(undefined);
  });
  it('distinguishes local and unbound names from library calls', () => {
    for (const [target, program] of [
      ['javascript@es5', 'console.log(utCommon.readLine());'],
      [
        'javascript@es5',
        "var utCommon = require('./other-common-library.cjs'); console.log(utCommon.readLine());",
      ],
      [
        'javascript@es5',
        "console.log(utCommon.readLine()); var utCommon = require('./common-library.cjs');",
      ],
      [
        'javascript@es5',
        "var utCommon = require('./common-library.cjs'); function f(utCommon) { return utCommon.readLine(); }",
      ],
      [
        'javascript@es5',
        "var utCommon = require('./common-library.cjs'); utCommon = other; console.log(utCommon.readLine());",
      ],
      ['r', 'cat(read_line())'],
      ['r', 'source("other.R")\ncat(read_line())'],
      [
        'r',
        'source("common_library.R")\nread_line <- function() { return("other") }\ncat(read_line())',
      ],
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
      ['c', 'long long answer'],
      ['objc', 'long long answer'],
      ['cpp', 'long long answer'],
      ['java', 'long answer'],
      ['java@1.4', 'long answer'],
      ['csharp', 'long answer'],
      ['csharp@5', 'long answer'],
      ['kotlin', 'val answer: Long'],
      ['r', 'value <- 0\n'],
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

describe('reading a single Unicode scalar', () => {
  const mixed = source
    .replace('readLine }', 'readCharacter, readLine }')
    .replace('first = readLine()', 'first = readCharacter()');
  for (const target of [
    'bash',
    'lean',
    'rocq',
    'agda',
    'matlab',
    'fortran',
    'gml',
    'r',
    'lua',
    'lua@5.1',
    'javascript',
    'javascript@es5',
    'typescript',
    'python',
    'python@2',
    'ada',
    'pascal',
    'd',
    'nim',
    'julia',
    'dart',
    'zig',
    'go',
    'rust',
    'ruby',
    'c',
    'objc',
    'cpp',
    'java',
    'java@1.4',
    'csharp',
    'csharp@5',
    'kotlin',
    'scala',
    'scala@2.9',
    'groovy',
    'vb',
    'swift',
    'swift@1',
    'php',
    'php@5',
    'perl',
    'nasm',
    'gas',
    'arm64',
    'llvm',
    'jvm',
    'cil',
    'wat',
  ]) {
    it(`keeps character and line reads distinct through ${target}`, () => {
      const expectedMixed = translator.toMeta(mixed, 'javascript');
      expect(termsOf(expectedMixed).has('character-input')).toBe(true);
      expect(termsOf(expectedMixed).has('standard-input')).toBe(true);
      expect(meaningDifference(expectedMixed, expected) !== undefined).toBe(
        true
      );
      const written = translator.translate(mixed, 'javascript', target);
      expect(
        meaningDifference(expectedMixed, translator.toMeta(written, target))
      ).toBe(undefined);
    });
  }
  it('loads the Bash library for character reads alone', () => {
    const only = source.replaceAll('readLine', 'readCharacter');
    const written = translator.translate(only, 'javascript', 'bash');
    expect(written).toContain('common_library.sh');
    expect(written).not.toContain('read_line');
    expect(
      meaningDifference(
        translator.toMeta(only, 'javascript'),
        translator.toMeta(written, 'bash')
      )
    ).toBe(undefined);
  });
});

for (const target of [
  'r',
  'ada',
  'pascal',
  'd',
  'nim',
  'julia',
  'dart',
  'zig',
  'go',
  'c',
  'objc',
  'cpp',
  'php',
  'php@5',
  'perl',
  'java',
  'java@1.4',
  'csharp',
  'csharp@5',
  'kotlin',
  'scala',
  'scala@2.9',
  'groovy',
  'vb',
  'swift',
  'swift@1',
  'javascript@es5',
]) {
  it(`preserves the file-lines operation through ${target}`, () => {
    const program = `import { readFileLines } from './common-library.mjs';
const lines = readFileLines("input.txt");
for (const line of lines) {
  console.log(line);
}
`;
    const meta = translator.toMeta(program, 'javascript');
    const output = translator.translate(program, 'javascript', target);
    if (target === 'go') {
      expect(output).toContain('utReadFileLines("input.txt")');
    }
    const back = translator.toMeta(output, target);
    expect(termsOf(back).has('file-lines')).toBe(true);
    expect(meaningDifference(meta, back)).toBe(undefined);
  });
}

it('distinguishes UTF-8 append from replacement across the file writers', () => {
  const program = `import { appendFile, writeFile } from './common-library.mjs';
writeFile("history.txt", "first");
appendFile("history.txt", "last");
`;
  const meta = translator.toMeta(program, 'javascript');
  expect(termsOf(meta).has('file-append')).toBe(true);
  for (const target of [
    'lean',
    'rocq',
    'agda',
    'bash',
    'blood',
    'kova',
    'rattle',
    'matlab',
    'fortran',
    'gml',
    'python',
    'ada',
    'pascal',
    'd',
    'nim',
    'julia',
    'dart',
    'zig',
    'go',
    'rust',
    'javascript@es5',
    'typescript',
    'ruby',
    'r',
    'lua',
    'c',
    'objc',
    'cpp',
    'php',
    'php@5',
    'perl',
    'java',
    'java@1.4',
    'csharp',
    'csharp@5',
    'kotlin',
    'scala',
    'scala@2.9',
    'groovy',
    'vb',
    'swift',
    'swift@1',
    'english',
  ]) {
    const output = translator.translate(program, 'javascript', target);
    const back = translator.toMeta(output, target);
    expect(meaningDifference(meta, back)).toBe(undefined);
  }
  const rejected = translator.unsupportedConcepts(program, 'javascript', 'wat');
  expect(rejected.map(({ concept }) => concept)).toContain('file-append');
  const unrelated = translator.toMeta('appendFile("a", "b");', 'javascript');
  expect(termsOf(unrelated).has('file-append')).toBe(false);
});

it('retains the path operations and the byte count in both directions', () => {
  const program = `import { isFile, isDirectory, isSymlink, listDirectory, realPath, fileSize, makeDirectory, removeDirectory, removeFile, renamePath, tryTruncateFile } from './common-library.mjs';
makeDirectory("docs");
const names = listDirectory("docs");
if (isDirectory("docs") && isFile("a") && !isSymlink("a")) {
  const target = realPath("a");
  const size = fileSize("a");
  if (tryTruncateFile("a", size - 1)) {
    renamePath("a", "b");
    removeFile("b");
  }
}
removeDirectory("docs");
`;
  const meta = translator.toMeta(program, 'javascript');
  expect(termsOf(meta).has('filesystem')).toBe(true);
  for (const target of [
    'lean',
    'rocq',
    'agda',
    'bash',
    'blood',
    'kova',
    'rattle',
    'matlab',
    'gml',
    'r',
    'lua',
    'lua@5.1',
    'ada',
    'pascal',
    'fortran',
    'd',
    'nim',
    'julia',
    'dart',
    'zig',
    'c',
    'objc',
    'swift',
    'swift@1',
    'vb',
    'csharp',
    'csharp@5',
    'kotlin',
    'scala',
    'scala@2.9',
    'groovy',
    'cpp',
    'ruby',
    'java',
    'php',
    'php@5',
    'perl',
    'javascript@es5',
    'go',
    'python',
    'rust',
    'typescript',
    'english',
  ]) {
    const written = translator.translate(program, 'javascript', target);
    if (target === 'java') {
      expect(written).toContain('long size = CommonLibrary.fileSize(');
    }
    if (target === 'perl') {
      expect(written).toContain('use utf8;');
    }
    const back = translator.toMeta(written, target);
    expect(meaningDifference(meta, back)).toBe(undefined);
  }
  expect(
    translator
      .unsupportedConcepts(program, 'javascript', 'wat')
      .map(({ concept }) => concept)
  ).toContain('filesystem');
  const unrelated = translator.toMeta(
    "program main\n    call make_directory('docs')\nend program main\n",
    'fortran'
  );
  expect(termsOf(unrelated).has('filesystem')).toBe(false);
});
