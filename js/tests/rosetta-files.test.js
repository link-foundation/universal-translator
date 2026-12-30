import { itNative as test } from './translation-only.js';
import { runJava } from '../../examples/programs/java-source.mjs';
import { createTranslator } from '../src/index.js';
import { meaningDifference } from '../src/meta/tree.js';
import { effectInputs } from '../../examples/rosetta/priority/classic-effects.mjs';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { describe, expect, it } from 'test-anywhere';
import {
  observeProgram,
  observePrograms,
} from '../../examples/programs/verify-native.mjs';
import { caseProblems } from '../../scripts/check-rosetta.mjs';

const javaOptions =
  'set -eu\n[ "$1" = -XX:+PerfDisableSharedMem ]\n[ "$2" = -XX:ActiveProcessorCount=2 ]\nshift 2\n';

test('compiles Crystal once and runs each input in a clean fixture directory', () => {
  const directory = mkdtempSync(join(tmpdir(), 'rosetta-crystal-'));
  const priorPath = process.env.PATH;
  try {
    writeFileSync(
      join(directory, 'crystal'),
      `#!/bin/sh
set -eu
[ "$1" = build ]
[ "$(basename "$2")" = program.cr ]
[ "$(cat "$2")" = 'puts gets' ]
[ "$3" = -o ]
mkdir "$(dirname "$0")/compiled"
cat > "$4" <<'EOF'
#!/bin/sh
set -eu
[ ! -e program.cr ]
mkdir seen
cat
EOF
chmod +x "$4"
`,
      { mode: 0o755 }
    );
    process.env.PATH = `${directory}${delimiter}${priorPath}`;
    const fixtures = [{ input: 'one\n' }, { input: 'two\n' }];
    const results = observePrograms('puts gets', 'crystal', fixtures);
    expect(results.map(({ stdout }) => stdout)).toEqual(['one\n', 'two\n']);
  } finally {
    process.env.PATH = priorPath;
    rmSync(directory, { recursive: true, force: true });
  }
});

test('launches Java file-byte programs and their library as compiled classes', () => {
  const directory = mkdtempSync(join(tmpdir(), 'rosetta-java-library-'));
  const priorPath = process.env.PATH;
  try {
    writeFileSync(
      join(directory, 'javac'),
      `#!/bin/sh
set -eu
[ "$#" -eq 4 ]
[ "$1" = -d ]
[ "$3" = "$2/Main.java" ]
[ -f "$3" ]
[ "$4" = "$2/CommonLibrary.java" ]
[ -f "$4" ]
touch "$2/Main.class" "$2/CommonLibrary.class"
`,
      { mode: 0o755 }
    );
    writeFileSync(
      join(directory, 'java'),
      `#!/bin/sh
${javaOptions}[ "$#" -eq 3 ]
[ "$1" = -cp ]
[ "$3" = Main ]
[ -f "$2/Main.class" ]
[ -f "$2/CommonLibrary.class" ]
printf 'compiled\\n'
`,
      { mode: 0o755 }
    );
    process.env.PATH = `${directory}${delimiter}${priorPath}`;
    const source =
      'class Main { public static void main(String[] args) { CommonLibrary.readFileBytes("input.bin"); } }';
    expect(observeProgram(source, 'java', {}).stdout).toBe('compiled\n');
  } finally {
    process.env.PATH = priorPath;
    rmSync(directory, { recursive: true, force: true });
  }
});

test('redirects a declared regular file to stdin and preserves all bytes', () => {
  const text = 'a\0\r\n\n🦊';
  const fixture = { stdinFile: 'in/data', files: { 'in/data': text } };
  const source = `import { fstatSync, readFileSync } from 'node:fs';
if (fstatSync(0).isFile()) process.stdout.write(readFileSync(0));`;
  expect(observeProgram(source, 'javascript', fixture).stdout).toBe(text);
  for (const change of [
    { input: '' },
    { stdinFile: '../data' },
    { stdinFile: 'missing' },
    { stdinFile: 'constructor' },
  ]) {
    const run = { ...fixture, ...change, stdout: text };
    expect(
      caseProblems({ revision: 1, runs: [run] }, { revision: 1 })
    ).toContain('missing or malformed behavioral expectations');
    expect(() => observeProgram(source, 'javascript', run)).toThrow(
      'stdinFile'
    );
  }
});

describe('Rosetta Code execution files', () => {
  test('launches a named JVM class from its declared package', () => {
    const directory = mkdtempSync(join(tmpdir(), 'rosetta-jvm-'));
    const priorPath = process.env.PATH;
    const source = readFileSync(
      new URL('../../examples/programs/binary/Greeting𐐀.class', import.meta.url)
    );
    try {
      writeFileSync(
        join(directory, 'java'),
        `#!/bin/sh
${javaOptions}[ "$#" -eq 4 ]
[ "$1" = -cp ]
[ "$3" = 'samples.Greeting𐐀' ]
[ -f "$2/samples/Greeting𐐀.class" ]
[ -f fixture.txt ]
printf 'native %s\\n' "$4"
`,
        { mode: 0o755 }
      );
      process.env.PATH = `${directory}${delimiter}${priorPath}`;
      expect(
        observeProgram(source, 'jvm-class', {
          args: ['two words'],
          files: { 'fixture.txt': 'fixture contents' },
        })
      ).toEqual({ stdout: 'native two words\n', files: [] });

      const invalid = Buffer.from(source);
      const nameStart = invalid.indexOf('samples/');
      expect(nameStart).toBeGreaterThan(0);
      for (const prefix of ['../test/', '@samples', '-samples']) {
        invalid.write(prefix, nameStart);
        expect(() => observeProgram(invalid, 'jvm-class', {})).toThrow(
          'invalid native class name'
        );
      }
      expect(() =>
        observeProgram(source.subarray(0, 20), 'jvm-class', {})
      ).toThrow('truncated field');
    } finally {
      process.env.PATH = priorPath;
      rmSync(directory, { recursive: true, force: true });
    }
  });

  for (const [target, tool, launch] of [
    ['bash', 'bash', 'interpreter'],
    ['php', 'php', 'interpreter'],
    ['java', 'java', 'interpreter'],
    ['c', 'gcc', 'compiler'],
    ['cpp', 'g++', 'compiler'],
    ['go', 'go', 'go build'],
  ]) {
    test(`passes stdin, arguments and files to native ${target}`, () => {
      const directory = mkdtempSync(join(tmpdir(), 'rosetta-io-'));
      const priorPath = process.env.PATH;
      try {
        const program = `#!/bin/sh
set -eu
[ "$#" -eq 1 ]
cat input.txt > output.txt
IFS= read -r line
printf '%s|%s\\n' "$line" "$1"
`;
        const compiler = `#!/bin/sh
set -eu
while [ "$1" != -o ]; do shift; done
cat > "$2" <<'PROGRAM'
${program}PROGRAM
chmod +x "$2"
`;
        const options =
          target === 'php'
            ? 'set -e\n[ "$1" = -d ] && [ "$2" = memory_limit=192M ] || exit 1\nshift 2\n'
            : target === 'java'
              ? javaOptions
              : '';
        const launcher =
          launch === 'interpreter'
            ? `#!/bin/sh\n${options}shift\n${program.split('\n').slice(1).join('\n')}`
            : launch === 'go build'
              ? compiler.replace('set -eu\n', 'set -eu\n[ "$1" = build ]\n')
              : compiler;
        writeFileSync(join(directory, tool), launcher, { mode: 0o755 });
        process.env.PATH = `${directory}${delimiter}${priorPath}`;
        const argument = target === 'go' ? 'two words.go' : 'two words';
        const result = observeProgram('', target, {
          input: 'stdin\n',
          args: [argument],
          files: { 'input.txt': 'fixture contents' },
          written: ['output.txt'],
        });
        expect(result).toEqual({
          stdout: `stdin|${argument}\n`,
          files: [['output.txt', Buffer.from('fixture contents')]],
        });
      } finally {
        process.env.PATH = priorPath;
        rmSync(directory, { recursive: true, force: true });
      }
    });
  }

  test('uses the same working directory to prepare and observe nested files', () => {
    const result = observeProgram(
      "require('node:fs').copyFileSync('nested/input.txt', 'nested/output.txt');",
      'javascript',
      {
        files: { 'nested/input.txt': 'input data' },
        written: ['nested/output.txt'],
      }
    );
    expect(result.files).toEqual([
      ['nested/output.txt', Buffer.from('input data')],
    ]);
  });

  test('resolves the common library beside the program and copies file contents unchanged', () => {
    const result = observeProgram(
      'import { readFile, writeFile } from "./common-library.mjs";\n' +
        'const contents = readFile("input.txt");\n' +
        'writeFile("output.txt", contents);\n',
      'javascript',
      {
        files: {
          'input.txt': '\uFEFFfirst\r\n\r\ncafé\nlast\0',
          'output.txt': 'stale output',
          'common-library.mjs': 'unrelated fixture content',
        },
        written: ['output.txt'],
      }
    );
    expect(result).toEqual({
      stdout: '',
      files: [['output.txt', Buffer.from('\uFEFFfirst\r\n\r\ncafé\nlast\0')]],
    });
  });

  test('keeps test files with the same name as the program separate from its source', () => {
    const result = observeProgram(
      "console.log(require('node:fs').readFileSync('program.js', 'utf8'));",
      'javascript',
      { files: { 'program.js': 'input data' } }
    );
    expect(result.stdout).toBe('input data\n');
  });
});

it('passes Kova file capabilities after the path and data', () => {
  const { kova } = effectInputs(16);
  expect(kova).toContain('ut_read_file_bytes("input.txt", io)');
  expect(kova).toContain('ut_write_file_bytes("output.txt", buffer, io)');
});

it('uses Ada character names for terminal controls and preserves their bytes', () => {
  const translator = createTranslator();
  for (const page of [5908, 5909, 5994, 6076, 6078, 6803, 7396, 7753]) {
    const fixture = JSON.parse(
      readFileSync(
        new URL(`../../examples/rosetta/${page}.json`, import.meta.url),
        'utf8'
      )
    );
    const { ada } = fixture.sources;
    expect(ada).toContain('Ada.Characters.Latin_1.');
    expect(ada).not.toContain(String.fromCharCode(7));
    expect(ada).not.toContain(String.fromCharCode(27));
    const meta = translator.toMeta(ada, 'ada');
    expect(
      meaningDifference(meta, translator.toMeta(fixture.source, 'javascript'))
    ).toBe(undefined);
  }
});

it('transports supplementary arguments when reusing a Java 1.4 compilation', () => {
  let compiled;
  const launches = [];
  runJava(
    'java-1.4',
    '/code/Main.java',
    [],
    {
      args: [],
      onCompiled: (launch) => {
        compiled = launch;
      },
    },
    {
      run(compiler, args) {
        expect(compiler).toBe('javac-1.4');
        expect(args.at(-1).endsWith('/LegacyJavaArguments.java')).toBe(true);
      },
      execute(command, args, execution) {
        expect(command).toBe('java-1.4');
        launches.push([...args, ...execution.args]);
      },
    }
  );
  compiled({ args: ['one two', '', '🦊'] });
  compiled({ args: ['a', 'é'] });
  expect(launches).toEqual([
    ['-classpath', '/code', 'Main'],
    [
      '-classpath',
      '/code',
      'LegacyJavaArguments',
      'Main',
      '006f006e0065002000740077006f',
      '',
      'd83edd8a',
    ],
    ['-classpath', '/code', 'Main', 'a', 'é'],
  ]);
});
