import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { createTranslator } from '../../js/src/index.js';

const translator = createTranslator();
const [, , rust] = process.argv;
const readers = [
  ['JavaScript', (source, language) => translator.toMeta(source, language)],
];
if (rust) {
  readers.push([
    'Rust',
    (source, language) =>
      JSON.parse(
        execFileSync(rust, ['meta', language, '-', '--json', '--shallow'], {
          encoding: 'utf8',
          input: source,
        })
      ),
  ]);
}

const expression = 'Math.floor(Math.random() * 20)';
const pythonImport = 'from random import randrange\n';
const draws = (values) => ({ randomDraws: { bound: 20, values } });
const hasRandom = (meta) =>
  JSON.stringify(meta).includes('"kind":"RandomBelow"');

for (const [name, read] of readers) {
  assert.ok(hasRandom(read(`console.log(${expression});`, 'javascript')));
  assert.ok(hasRandom(read(`${pythonImport}print(randrange(20))\n`, 'python')));
  for (const [language, source] of [
    ['javascript', `console.log(${expression.replace('20', '0')});`],
    ['javascript', `console.log(${expression.replace('20', '2147483648')});`],
    ['javascript', `Math.random = other;\nconsole.log(${expression});`],
    ['javascript', `function emit(Math) { console.log(${expression}); }`],
    ['python', `print(randrange(20))\n${pythonImport}`],
    ['python', `${pythonImport}print(randrange(20.0))\n`],
    [
      'python',
      `${pythonImport}print(randrange(20))\nprint(randrange(1, 20))\n`,
    ],
    ['python', `${pythonImport}randrange = other\nprint(randrange(20))\n`],
    ['python', 'from other import randrange\nprint(randrange(20))\n'],
  ]) {
    assert.ok(!hasRandom(read(source, language)), `${language} ${source}`);
  }
  console.log(`PASS ${name} reads bounded draws and preserves other calls`);
}

const printsThenDrawsAgain = `console.log(${expression});\nMath.random();`;
assert.throws(
  () => observeProgram(printsThenDrawsAgain, 'javascript', draws([10])),
  /random draw after fixture exhaustion/u
);
assert.throws(
  () =>
    observeProgram(`console.log(${expression});`, 'javascript', draws([0, 10])),
  /program stopped with unused random draws/u
);
assert.throws(
  () =>
    observeProgram(
      `${pythonImport}print(randrange(19))\n`,
      'python',
      draws([10])
    ),
  /random draw bound differs from fixture/u
);
assert.throws(
  () => observeProgram('print(10)\n', 'python', draws([20])),
  /malformed random draw fixture/u
);
console.log('PASS native replay detects extra, missing and out-of-range draws');
