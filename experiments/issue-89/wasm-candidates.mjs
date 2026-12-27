// Screen deterministic, independently executed recipes before selecting
// fixtures. The two readers and the assembled program must all agree.
import { Buffer } from 'node:buffer';
import { readFileSync } from 'node:fs';
import wabt from 'wabt';
import { runWasm } from '../../examples/programs/run-wasm.mjs';
import { controlledFile } from '../../examples/rosetta/priority/controlled.mjs';
import { typedFile } from '../../examples/rosetta/priority/typed-inputs.mjs';
import {
  renderWat,
  wasmFile,
} from '../../examples/rosetta/priority/wasm-inputs.mjs';
import {
  checkedTranslation,
  javascriptEngine,
  assertBehavior,
} from '../../scripts/check-rosetta.mjs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
const entries = (file) =>
  readFileSync(file, 'utf8')
    .trimEnd()
    .split('\n')
    .map((line) => JSON.parse(line));
const assembler = await wabt();
const engine = javascriptEngine();
const selected = new Set(process.argv.slice(2).map(Number));
const pages = new Set(
  [...entries(wasmFile), ...entries(typedFile)].map((r) => r.pageid)
);

function assemble(pageid, wat) {
  const mod = assembler.parseWat(`${pageid}.wat`, wat);
  try {
    mod.validate();
    return Buffer.from(mod.toBinary({}).buffer);
  } finally {
    mod.destroy();
  }
}

function metered(wat) {
  // Limit trial executions to one million function entries and loop iterations.
  const guard =
    'global.get $fuel\ni32.eqz\nif\nunreachable\nend\nglobal.get $fuel\ni32.const 1\ni32.sub\nglobal.set $fuel';
  return wat
    .replace(/^(\(func [^\n]+\n(?: {2}\(local [^\n]+\n)*)/gmu, `$1${guard}\n`)
    .replace(/^ {2}loop$/gmu, `  loop\n${guard}`)
    .replace(
      /^\(func /mu,
      '(global $fuel (mut i32) (i32.const 1000000))\n(func '
    );
}
for (const { pageid, rows } of entries(controlledFile)) {
  if (!pages.has(pageid) || (selected.size && !selected.has(pageid))) {
    continue;
  }
  let step = 'render';
  try {
    const { runs } = JSON.parse(
      readFileSync(new URL(`../${pageid}.json`, controlledFile), 'utf8')
    );
    if (
      runs.some((r) =>
        Object.keys(r).some(
          (key) => key !== 'stdout' && !(key === 'input' && r.input === '')
        )
      )
    ) {
      throw new Error('external input');
    }
    const wat = renderWat(rows);
    step = 'assemble';
    const bytes = assemble(pageid, wat);
    step = 'execute';
    const output = await runWasm(assemble(pageid, metered(wat)));
    if (!runs.length || runs.some((r) => r.stdout !== output)) {
      throw new Error('different stdout');
    }
    for (const [id, source] of [
      ['wat', wat],
      ['wasm', bytes],
    ]) {
      step = id;
      const js = checkedTranslation(engine, source, id, 'javascript');
      assertBehavior(observeProgram, js, 'javascript', runs);
    }
    console.log(pageid);
  } catch (error) {
    console.error(pageid, step, error.message.split('\n')[0].slice(0, 140));
  }
}
