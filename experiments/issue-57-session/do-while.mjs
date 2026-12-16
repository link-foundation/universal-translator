import { naturalLanguageIds } from '../../js/src/natural/catalog.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import task from '../../examples/rosetta/1175.json' with { type: 'json' };
import { assembleWat } from '../../examples/programs/run-wasm.mjs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
  verifyContract,
} from '../../scripts/check-rosetta.mjs';

// The controlled-tasks group exercises these profiles via JavaScript.
const controlled = new Set(naturalLanguageIds());
const folder = new URL(
  '../../examples/rosetta/loops-do-while/',
  import.meta.url
);
const fixture = (file) => readFileSync(new URL(file, folder));
assert.equal(task.source, fixture('count.js').toString());
for (const [target, file] of Object.entries({
  c: 'count.c',
  cpp: 'count.cpp',
  csharp: 'Program.cs',
  java: 'Main.java',
  python: 'count.py',
  ruby: 'count.rb',
  typescript: 'count.ts',
  wat: 'count.wat',
})) {
  assert.equal(task.sources[target], fixture(file).toString());
}
assert.deepEqual(task.binaries['jvm-class'], [
  fixture('Main.class').toString('base64'),
]);
const wasm = fixture('count.wasm');
assert.deepEqual(task.binaries.wasm, [wasm.toString('base64')]);
assert.deepEqual(
  assembleWat(fileURLToPath(new URL('count.wat', folder))),
  wasm
);

const rust = process.argv[2];
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
const report = (error) => {
  console.error(error);
  process.exitCode = 1;
};
verifyContract(task, { title: 'Loops/Do-while' }, engines, report, [
  'javascript',
  ...Object.keys(task.sources).filter((id) => !controlled.has(id)),
]);

const cases = [
  {
    source: `function check() {
  console.log(9);
  return false;
}
do {
  console.log(8);
}
while (check())
console.log(7);
`,
    stdout: '8\n9\n7\n',
  },
  {
    source: `let ut_do_first6 = 1;
do ut_do_first6 += 1; while (ut_do_first6 < 3);
console.log(ut_do_first6);
`,
    stdout: '3\n',
  },
  {
    source: `let loops = 0;
do {
  let inner = 0;
  do {
    inner += 1;
    console.log(inner);
  } while (inner < 2);
  loops += 1;
} while (loops < 2);
`,
    stdout: '1\n2\n1\n2\n',
  },
];
for (const engine of engines) {
  for (const { source, stdout } of cases) {
    const runs = [{ stdout }];
    assertBehavior(observeProgram, source, 'javascript', runs);
    const output = engine.translate(source, 'javascript', 'javascript');
    engine.assertMeaning(source, output, 'javascript');
    assertBehavior(observeProgram, output, 'javascript', runs);
  }
  console.log(
    `PASS ${engine.name} condition ordering, private flag and nested post-tests`
  );
}
