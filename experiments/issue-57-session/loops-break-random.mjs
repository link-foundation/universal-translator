import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { createTranslator } from '../../js/src/index.js';
import { javascriptEngine, rustEngine } from '../../scripts/check-rosetta.mjs';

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
  assert.ok(hasRandom(read('print(math.random(0, 19))\n', 'lua')));
  assert.ok(hasRandom(read('puts rand(20)\n', 'ruby')));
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
    ['lua', 'print(math.random(19))\n'],
    ['lua', 'print(math.random(1, 20))\n'],
    ['lua', 'print(math.random(0, 2147483647))\n'],
    ['lua', 'print(math.random(0, 19))\nprint(math.random(19))\n'],
    ['lua', 'local math = external\nprint(math.random(0, 19))\n'],
    ['lua', 'math.randomseed(4)\nprint(math.random(0, 19))\n'],
    ['ruby', 'def rand(limit)\n  return 3\nend\nputs rand(20)\n'],
    ['ruby', 'puts rand(2.5)\n'],
    ['ruby', 'puts rand(0)\n'],
    ['ruby', 'srand(4)\nputs rand(20)\n'],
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
for (const [language, source] of [
  ['lua', 'print(math.random(0, 18))\n'],
  ['ruby', 'puts rand(19)\n'],
]) {
  assert.throws(
    () => observeProgram(source, language, draws([10])),
    /random draw bound differs from fixture/u
  );
}
console.log('PASS native replay detects extra, missing and out-of-range draws');

const earlyExit = `while (true) {
  console.log(10);
  break;
  console.log(20);
}
`;
for (const engine of [
  javascriptEngine(),
  ...(rust ? [rustEngine(rust)] : []),
]) {
  const lua = engine.translate(earlyExit, 'javascript', 'lua@5.1');
  engine.assertMeaning(earlyExit, lua, 'javascript', 'lua@5.1');
  assert.equal(observeProgram(lua, 'lua@5.1', {}).stdout, '10\n');
  console.log(`PASS ${engine.name} Lua 5.1 break before trailing statements`);
}
