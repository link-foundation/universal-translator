// Only screen recipes already reviewed in the native integer machine profiles.
import { Buffer } from 'node:buffer';
import { readFileSync } from 'node:fs';
import wabt from 'wabt';
import { readWasmBinary } from '../../js/src/index.js';
import { controlledFile } from '../../examples/rosetta/priority/controlled.mjs';
import { profiles } from '../../examples/rosetta/priority/verified-recipes.mjs';
import { renderStackWat } from '../../examples/rosetta/priority/wasm-stack.mjs';
import { wasmFile } from '../../examples/rosetta/priority/wasm-inputs.mjs';
import {
  assertBehavior,
  checkedTranslation,
  fixtureObserver,
  javascriptEngine,
  rustEngine,
} from '../../scripts/check-rosetta.mjs';

const assembler = await wabt();
const engine = javascriptEngine();
const rust =
  process.env.WASM_RUST_TRANSLATOR &&
  rustEngine(process.env.WASM_RUST_TRANSLATOR);
const selected = new Set(process.argv.slice(2).map(Number));
const entries = (file) =>
  readFileSync(file, 'utf8')
    .trimEnd()
    .split('\n')
    .map((row) => JSON.parse(row));
const seen = new Set(
  entries(wasmFile)
    .filter((row) => !row.layout)
    .map((row) => row.pageid)
);
for (const { pageid, rows } of entries(controlledFile)) {
  if (
    !profiles.jvm.reviewed.includes(pageid) ||
    (process.argv.length > 2 ? !selected.delete(pageid) : seen.has(pageid))
  ) {
    continue;
  }
  let stage = 'render';
  try {
    const wat = renderStackWat(rows);
    stage = 'assemble';
    const mod = assembler.parseWat(`${pageid}.wat`, wat);
    let bytes;
    try {
      mod.validate();
      bytes = Buffer.from(mod.toBinary({}).buffer);
    } finally {
      mod.destroy();
    }
    if (process.env.ROSETTA_VERBOSE && selected.size) {
      console.error(pageid, bytes.length, wat);
      const { main, functions } = readWasmBinary(bytes);
      for (const fn of [...functions, main]) {
        console.error(
          fn.name,
          fn.code
            .map((instruction, index) => [index, ...instruction].join(' '))
            .join('\n')
        );
      }
    }
    const { runs } = JSON.parse(
      readFileSync(new URL(`../${pageid}.json`, controlledFile), 'utf8')
    );
    const observe = fixtureObserver();
    for (const [language, source] of [
      ['wat', wat],
      ['wasm', bytes],
    ]) {
      for (const reader of [engine, rust].filter(Boolean)) {
        stage = `${reader.name}-${language}`;
        const output = checkedTranslation(
          reader,
          source,
          language,
          'javascript'
        );
        if (reader !== engine) {
          engine.assertMeaning(source, output, language, 'javascript');
        }
        stage += '-behavior';
        assertBehavior(observe, output, 'javascript', runs);
      }
    }
    stage = 'native';
    assertBehavior(observe, bytes, 'wasm', runs);
    console.log(pageid);
  } catch (error) {
    if (process.argv.length > 2) {
      process.exitCode = 1;
    }
    console.error(
      pageid,
      stage,
      error.message.split('\n').slice(0, 2).join(' ').slice(0, 180)
    );
  }
}
if (selected.size) {
  throw new Error(
    `Expected reviewed machine inputs for pages ${[...selected].join(', ')}`
  );
}
