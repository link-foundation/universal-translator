import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'test-anywhere';
import { createTranslator } from '../src/index.js';
import { walk } from '../src/meta/tree.js';

const translator = createTranslator();
const source = readFileSync(
  new URL(
    '../../examples/rosetta/file-input-output/Main.java',
    import.meta.url
  ),
  'utf8'
);

function fileOperations(program, from = 'java') {
  const operations = [];
  walk(translator.toMeta(program, from), (item) => {
    if (['ReadFileBytes', 'WriteFileBytes'].includes(item.kind)) {
      operations.push(item.kind);
    }
  });
  return operations;
}

describe('Java NIO source file I/O', () => {
  it('reads the Java common library without capturing local classes', () => {
    const common = `class Main {
      public static void main(String[] args) {
        int[] contents = CommonLibrary.readFileBytes("input.txt");
        CommonLibrary.writeFileBytes("output.txt", contents);
      }
    }`;
    expect(fileOperations(common)).toEqual(['ReadFileBytes', 'WriteFileBytes']);
    expect(
      fileOperations(`${common}
      class CommonLibrary {
        static int[] readFileBytes(String path) { return new int[1]; }
        static void writeFileBytes(String path, int[] bytes) {}
      }`)
    ).toEqual([]);
    expect(fileOperations(`package example;\n${common}`)).toEqual([]);
  });

  it('lifts the pinned file copy as raw bytes', () => {
    expect(fileOperations(source)).toEqual(['ReadFileBytes', 'WriteFileBytes']);
  });

  it('keeps local aliases without materializing signed byte values', () => {
    const aliases = source
      .replace(
        'import java.nio.file.Paths;',
        'import java.nio.file.Paths;\nimport java.nio.file.Path;'
      )
      .replace(
        'Files.write(Paths.get("output.txt"), contents);',
        `byte[] copy = contents;
        Path destination = Paths.get("output.txt");
        Path alias = destination;
        Files.write(alias, copy);`
      );
    expect(fileOperations(aliases)).toEqual([
      'ReadFileBytes',
      'WriteFileBytes',
    ]);
  });

  for (const [label, candidate, edition] of [
    ['Java 1.4', source, 'java@1.4'],
    [
      'a conflicting import',
      source.replace('java.nio.file.Files', 'other.Files'),
    ],
    [
      'a shadowing parameter',
      source.replace('String[] args', 'String[] Files'),
    ],
    ['a nonportable path', source.replace('input.txt', 'dir//input.txt')],
    [
      'several path segments',
      source.replace('"input.txt"', '"dir", "input.txt"'),
    ],
    ['explicit open options', source.replace('contents);', 'contents, null);')],
    [
      'a signed byte use',
      source.replace(
        'Files.write',
        'System.out.println(contents[0]); Files.write'
      ),
    ],
  ]) {
    it(`keeps ${label} outside the recognized file operations`, () => {
      expect(fileOperations(candidate, edition)).toEqual([]);
    });
  }
});
