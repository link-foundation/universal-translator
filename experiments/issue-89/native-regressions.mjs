// Compile generated translations in an isolated directory, including
// small integers alongside values beyond the signed 32-bit range.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createTranslator, checkEquivalence } from '../../js/src/index.js';

import { compilePascal } from './pascal-compiler.mjs';

const translator = createTranslator();
const cwd = mkdtempSync(join(tmpdir(), 'ut-native-'));
const libraries = resolve('common-library');
const run = (command, ...args) =>
  execFileSync(command, args, { cwd, encoding: 'utf8' });

function compiled(source, to, input = '') {
  const result = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to,
  });
  assert.deepEqual(result.differences, []);
  if (to === 'pascal') {
    return run(compilePascal(result.translation, cwd));
  }
  if (to === 'fortran') {
    writeFileSync(join(cwd, 'program.f90'), result.translation);
    const runtime = result.translation.includes('use common_library')
      ? [join(libraries, 'common_library.f90')]
      : [];
    run(
      'gfortran',
      '-std=f2018',
      '-fcheck=all',
      ...runtime,
      'program.f90',
      '-o',
      'main'
    );
    return run('./main');
  }
  if (to === 'd') {
    writeFileSync(join(cwd, 'program.d'), result.translation);
    run(
      process.env.GDC ?? 'gdc',
      '-Wall',
      '-Werror',
      'program.d',
      '-o',
      'main'
    );
    return run('./main');
  }
  if (to === 'java' || to.startsWith('java@')) {
    writeFileSync(join(cwd, 'Main.java'), result.translation);
    run(
      'javac',
      '-J-XX:ActiveProcessorCount=1',
      '-J-Xmx96m',
      '-d',
      cwd,
      join(libraries, 'CommonLibrary.java'),
      'Main.java'
    );
    return run(
      'java',
      '-XX:ActiveProcessorCount=1',
      '-Xmx48m',
      '-cp',
      cwd,
      'Main'
    );
  }
  const file = to === 'c' ? 'main.c' : 'main.m';
  writeFileSync(join(cwd, file), result.translation);
  run('clang', '-I', libraries, file, '-o', 'main', '-lm');
  return execFileSync('./main', { cwd, encoding: 'utf8', input });
}

function signedRealRemainder() {
  const source = `const n = -3;
const a = 7.5;
console.log(-7.5 % 3);
console.log(a % n);
console.log(n % 2.5);
console.log(-9 % 4);
let y = -5.75;
y = y % n;
console.log(y);`;
  const expected = '-1.5\n1.5\n-0.5\n-1\n-2.75\n';
  for (const to of ['c', 'objc']) {
    assert.equal(compiled(source, to), expected, to);
  }
  for (const [to, command, args] of [
    ['php', 'php', []],
    ['swift', 'swift', ['-j', '1']],
    ['go', 'go', ['run', '-p', '1']],
    ['cpp', 'clang++', ['-std=c++17', '-o', 'main']],
  ]) {
    const file = `main.${to}`;
    writeFileSync(
      join(cwd, file),
      translator.translate(source, 'javascript', to)
    );
    const output = run(command, ...args, file);
    assert.equal(to === 'cpp' ? run('./main') : output, expected, to);
  }
}

function objcStreams() {
  const source = `import { readCharacter, appendFile, writeFile, fileSize, readFile } from './common-library.mjs';
writeFile("data", "A");
appendFile("data", readCharacter());
console.log(fileSize("data"));
console.log(readFile("data"));`;
  assert.equal(compiled(source, 'objc', '🍏tail'), '5\nA🍏\n');
}

function pascalArrayWrites() {
  const source =
    'function zeroFirst(list) { list[0] = 0; } const values = [5, 6]; zeroFirst(values); console.log(values[0]);';
  assert.equal(compiled(source, 'pascal'), '0\n');
}

function fortranArrayReturns() {
  for (const fill of ['7', '1.5']) {
    const source = `function fresh(n) { return new Array(n + 2).fill(${fill}); }
const values = fresh(4);
console.log(values[5]);`;
    assert.equal(compiled(source, 'fortran'), `${fill}\n`);
  }
}

function fortranGuardedArrays() {
  const source = `function increment(items) {
  let i = 0;
  while (i < items.length && (i === 0 || items[i] > 0)) {
    items[i] = items[i] + 1;
    i = i + 1;
  }
  if (i === items.length || items[i] < 0) { return i; }
  return 0;
}
console.log(increment([]));
console.log(increment([-3, 2]));`;
  assert.equal(compiled(source, 'fortran'), '0\n2\n');
}

function fortranTextArrays() {
  const source = `function row() { return ["a", "é"]; }
const xs = row();
console.log(xs[1]);
xs[1] = "end  ";
console.log(xs[1]);
const ys = new Array(2).fill("z");
console.log(ys[0]);`;
  assert.equal(compiled(source, 'fortran'), 'é\nend  \nz\n');
}

function dArrayReturns() {
  for (const [fill, expected] of [
    ['0.0', '0'],
    ['1.5', '1.5'],
    ['7', '7'],
  ]) {
    const source = `function fresh(n) { return new Array(n).fill(${fill}); }
const values = fresh(4);
console.log(values[0]);`;
    assert.equal(compiled(source, 'd'), `${expected}\n`);
  }
}

function rangeProgram(to) {
  const source = `lo = 1
hi = 0
it = 2
for term in range(lo, hi):
    print(term)
for term in range(3, 1):
    print(term)
for term in range(-2, -1):
    print(term)
for term in range(hi, it):
    print(term)
`;
  const result = checkEquivalence(translator, {
    source,
    from: 'python',
    to,
  });
  assert.deepEqual(result.differences, []);
  return result.translation;
}

function groovyRanges() {
  writeFileSync(join(cwd, 'Main.groovy'), rangeProgram('groovy'));
  const result = process.env.GROOVY_JAR
    ? run(
        'java',
        '-XX:ActiveProcessorCount=1',
        '-Xmx128m',
        '-XX:MaxMetaspaceSize=128m',
        '-cp',
        resolve(process.env.GROOVY_JAR),
        'groovy.ui.GroovyMain',
        'Main.groovy'
      )
    : run('groovy', 'Main.groovy');
  assert.equal(result, '-2\n0\n1\n');
}

function swiftRanges() {
  writeFileSync(join(cwd, 'main.swift'), rangeProgram('swift'));
  run('swiftc', '-j', '1', 'main.swift', '-o', 'main');
  assert.equal(run('./main'), '-2\n0\n1\n');
}

function keys() {
  writeFileSync(join(cwd, 'nul'), new Uint8Array([0]));
  run(
    'clang',
    '-I',
    libraries,
    resolve('experiments/issue-89/map-keys.c'),
    '-o',
    'keys'
  );
  run('./keys');
}

// Run the historical source profiles on the installed JVM. The linked
// implementation uses only APIs available in both requested editions.
function javaGrowth() {
  const source = `const labels = ["first"];
const weights = [1.5];
const numbers = [7];
if (labels.length === 1) {
    labels.push("second");
    weights.push(2.75);
    numbers.push(8);
}
console.log(labels[1]);
console.log(weights[1]);
console.log(numbers[1]);`;
  for (const to of ['java@1.4', 'java@5']) {
    assert.equal(compiled(source, to), 'second\n2.75\n8\n');
    assert.equal(
      compiled(source.replace('push(8)', 'push(3000000000)'), to),
      'second\n2.75\n3000000000\n'
    );
  }
}

function cppExtraction() {
  const path = resolve('examples/programs/library/cpp-stream-extraction.cpp');
  const source = readFileSync(path, 'utf8');
  run('g++', '-std=c++17', path, '-o', 'extract');
  const commands = [
    ['javascript', 'node', 'extract.cjs'],
    ['python', 'python3', 'extract.py'],
    ['java', 'java', 'Main.java'],
    ['bash', 'bash', 'extract.sh'],
    ['rust', './from-rust', 'extract.rs'],
    ['c', './from-c', 'extract.c'],
    ['objc', './from-objc', 'extract.m'],
    ['wat', 'node', 'extract.wasm'],
  ];
  const examples = [
    '',
    'no-number',
    `${'a'.repeat(4097)} 42`,
    ' \t\v\r猫\f+0042x',
    'bad +',
    'a\0b 0',
    'a\0b -1',
    'a 2147483647',
    'a 2147483648',
    'a -2147483648',
    'a -2147483649',
    'a 500000000000000000000000',
    Buffer.from([255, 128, 32, 49]),
  ].map((input) => ({
    input,
    expected: execFileSync('./extract', [], { cwd, input }),
  }));
  for (const [to, command, file] of commands) {
    const report = checkEquivalence(translator, { source, from: 'cpp', to });
    assert.deepEqual(report.differences, []);
    writeFileSync(
      join(cwd, to === 'wat' ? 'extract.wat' : file),
      report.translation
    );
    if (to === 'wat') {
      run(
        process.env.WAT2WASM || resolve('node_modules/.bin/wat2wasm'),
        'extract.wat',
        '-o',
        file
      );
    } else if (to === 'java') {
      run('javac', '-J-Xmx128m', file);
    } else if (to === 'rust') {
      run('rustc', '--edition', '2021', file, '-o', 'from-rust');
    } else if (to === 'c' || to === 'objc') {
      run('clang', '-I', libraries, file, '-o', command);
    }
    const args = {
      java: ['-Xmx64m', '-XX:ActiveProcessorCount=1', 'Main'],
      wat: [resolve('examples/programs/run-wasm.mjs'), file],
    };
    const argv = args[to] ?? (command.startsWith('./') ? [] : [file]);
    for (const { input, expected } of examples) {
      const actual = execFileSync(command, argv, { cwd, input });
      assert.deepEqual(
        actual,
        expected,
        `${to} input ${JSON.stringify(input)}`
      );
    }
  }
}

function javascript() {
  const script = resolve('experiments/issue-89/socket-runtime.cjs');
  run('node', script);
  run(
    'node',
    '-e',
    'globalThis.SharedArrayBuffer=undefined;require(process.argv[1])',
    script
  );
}

function tcp() {
  run(
    'clang',
    '-I',
    libraries,
    resolve('experiments/issue-89/tcp.c'),
    '-o',
    'tcp'
  );
  run('./tcp');
}

function absolute() {
  for (const to of ['c', 'objc']) {
    for (const n of [7, 4294967296]) {
      assert.equal(
        compiled(
          `console.log(Math.abs(-${n})); console.log(Math.abs(-1.25));`,
          to
        ),
        `${n}\n1.25\n`
      );
    }
  }
}

function collections() {
  for (const to of ['java', 'c', 'objc']) {
    for (const n of [3, 4294967296]) {
      const source = `import {mapCreate,mapSet,mapGet,stackCreate,stackPush,stackPeek,stackPop,queueCreate,queueEnqueue,queuePeek,queueDequeue} from '../../common-library/common-library.mjs';
const m = mapCreate();
mapSet(m, "blue", 2);
mapSet(m, "blue", ${n});
console.log(mapGet(m, "blue"));
const s = stackCreate();
stackPush(s, ${n});
console.log(stackPeek(s));
console.log(stackPop(s));
const q = queueCreate();
queueEnqueue(q, ${n});
console.log(queuePeek(q));
console.log(queueDequeue(q));`;
      assert.equal(compiled(source, to), `${n}\n`.repeat(5));
    }
  }
}

try {
  for (const check of [
    keys,
    signedRealRemainder,
    objcStreams,
    cppExtraction,
    javaGrowth,
    tcp,
    javascript,
    absolute,
    collections,
    dArrayReturns,
    fortranArrayReturns,
    fortranGuardedArrays,
    fortranTextArrays,
    pascalArrayWrites,
    swiftRanges,
    groovyRanges,
  ]) {
    if (process.argv.length === 2 || process.argv.includes(check.name)) {
      check();
      console.log(`Verified ${check.name}`);
    }
  }
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
