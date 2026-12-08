import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  javascriptRuntime,
  javascriptStdinArgs,
} from '../examples/programs/javascript-runtime.mjs';
import { runWat } from '../examples/programs/run-wasm.mjs';

const path = (relative) => fileURLToPath(new URL(relative, import.meta.url));
const fixtures = path('../examples/programs/binary/');
const cli = path('../bin/universal-translator.js');
const arithmetic = 'Café 😀 39740\n-7\n-1\n0\n-1\n';
const increment =
  '2147483647\n-2147483648\n2147483647\n2147483646\n-2147450883\n2147483645\n';
const translators = [['JavaScript', javascriptRuntime, [cli]]];
if (process.env.JVM_RUST_TRANSLATOR) {
  translators.push(['Rust', process.env.JVM_RUST_TRANSLATOR, []]);
}

const targets = ['javascript', 'python', 'c', 'wat'];
const arrayBounds = join(fixtures, 'ArrayBounds.class');
const boundsTargets = [
  ['javascript', javascriptRuntime, javascriptStdinArgs()],
  ['python', process.env.PYTHON || 'python3', ['-']],
];
const execute = (binary, args, input) =>
  execFileSync(binary, args, {
    input,
    encoding: 'utf8',
    maxBuffer: 256 * 1024,
  });
const java = (directory, name) =>
  execute('java', ['-Dfile.encoding=UTF-8', '-cp', directory, name]);

function runTranslated(target, translated, directory) {
  if (target === 'javascript') {
    return execute(javascriptRuntime, javascriptStdinArgs(), translated);
  }
  if (target === 'python') {
    return execute(process.env.PYTHON || 'python3', ['-'], translated);
  }
  if (target === 'c') {
    const executable = join(directory, 'translated');
    execute(
      process.env.CC || 'cc',
      ['-std=c11', '-x', 'c', '-o', executable, '-'],
      translated
    );
    return execute(executable, []);
  }
  const file = join(directory, 'translated.wat');
  writeFileSync(file, translated);
  return runWat(file);
}

function expectTrap(binary, args, expected, input) {
  const result = spawnSync(binary, args, { input, encoding: 'utf8' });
  assert.ifError(result.error);
  assert.equal(result.signal, null);
  assert.notEqual(result.status, 0);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, expected);
}

function verifyArrayBounds(directory) {
  const file = join(directory, 'ArrayBounds.class');
  const original = readFileSync(arrayBounds);
  const initializers = original.indexOf(
    Buffer.from([0x06, 0xbc, 0x0a, 0x4c, 0x04, 0x3d, 0x04, 0x3e])
  );
  assert.ok(initializers > 0);
  for (const [operation, offset, opcode] of [
    ['negative store index', 4, 0x02],
    ['upper load index', 6, 0x06],
  ]) {
    const bytes = Buffer.from(original);
    bytes[initializers + offset] = opcode;
    writeFileSync(file, bytes);
    expectTrap(
      'java',
      ['-cp', directory, 'ArrayBounds'],
      /ArrayIndexOutOfBoundsException/u
    );
    for (const [engine, translator, prefix] of translators) {
      for (const [target, runner, args] of boundsTargets) {
        const translated = execute(translator, [
          ...prefix,
          'translate',
          'jvm-class',
          target,
          file,
          '--all-or-nothing',
        ]);
        expectTrap(runner, args, /Machine trap/u, translated);
        console.log(
          `PASS ${operation} traps in JVM and ${target} using ${engine}`
        );
      }
    }
  }
}

const temp = mkdtempSync(join(tmpdir(), 'universal-translator-jvm-'));
try {
  const releases =
    process.argv.length > 2 ? process.argv.slice(2) : ['8', '17'];
  const classFiles = [
    ['committed Java 8', join(fixtures, 'StackArithmetic.class'), arithmetic],
    ['committed Java 8', join(fixtures, 'LocalIncrement.class'), increment],
    ['committed Java 8', join(fixtures, 'IntegerBranches.class'), '7\n7\n'],
    [
      'committed Java 8',
      join(fixtures, 'EarlyReturns.class'),
      'zero\nnonzero\n-1\n0\n1\n-64\n1\npositive\nzero or negative\n',
      ['javascript', 'python'],
    ],
    ['committed Java 8', join(fixtures, 'IntegerLoops.class'), '1\n2\n2\n3\n'],
    [
      'committed Java 8',
      join(fixtures, 'IntegerWrap.class'),
      '-2147483648\n2147483647\n-2147483647\n0\n-2\n6\n',
    ],
    ['committed Java 8', arrayBounds, '7\n', ['javascript', 'python']],
    ['committed Java 8', join(fixtures, 'BranchValues.class'), '1\n0\n-1\n'],
  ];
  for (const release of releases) {
    assert.match(release, /^(?:[89]|1[0-9]|2[01])$/u);
    const directory = join(temp, `jdk-${release}`);
    mkdirSync(directory);
    execute('javac', [
      '--release',
      release,
      '-Xlint:-options',
      '-encoding',
      'UTF-8',
      '-g',
      '-d',
      directory,
      join(fixtures, 'StackArithmetic.java'),
    ]);
    classFiles.push([
      `Java ${release}`,
      join(directory, 'StackArithmetic.class'),
      arithmetic,
    ]);
  }
  for (const [
    edition,
    classFile,
    expected,
    observedTargets = targets,
  ] of classFiles) {
    const name = basename(classFile, '.class');
    const reference = java(dirname(classFile), name);
    assert.equal(reference, expected);
    const bytes = readFileSync(classFile);
    for (const [engine, translator, prefix] of translators) {
      for (const target of observedTargets) {
        const args = [
          ...prefix,
          'translate',
          'jvm-class',
          target,
          '--all-or-nothing',
        ];
        const translated = execute(translator, [...args, classFile]);
        assert.equal(execute(translator, [...args, '-'], bytes), translated);
        assert.equal(await runTranslated(target, translated, temp), reference);
        console.log(
          `PASS ${edition} ${name} class ${bytes.readUInt16BE(6)}.0 → ${target} using ${engine}`
        );
      }
    }
  }
  verifyArrayBounds(temp);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
