// node experiments/issue-89/build-wasm-inputs.mjs
// Only reviewed, deterministic programs. WABT assembles the input, independently
// of either translator. Never substitute the expected output into a module.
import { readFileSync, writeFileSync } from 'node:fs';
import { Buffer } from 'node:buffer';
import wabt from 'wabt';
import { runWasm } from '../../examples/programs/run-wasm.mjs';
import { controlledFile } from '../../examples/rosetta/priority/controlled.mjs';
import {
  renderWat,
  wasmEntry,
  wasmFile,
} from '../../examples/rosetta/priority/wasm-inputs.mjs';

const selected = new Set([
  272, 451, 552, 634, 1180, 1390, 1595, 1667, 1975, 2301, 2312, 3171, 7032,
  7361, 7414, 9740, 14340,
]);
const assembler = await wabt();
const out = [];
for (const line of readFileSync(controlledFile, 'utf8').trimEnd().split('\n')) {
  const recipe = JSON.parse(line);
  const { pageid } = recipe;
  if (!selected.delete(pageid)) {
    continue;
  }
  const test = JSON.parse(
    readFileSync(new URL(`../${pageid}.json`, controlledFile), 'utf8')
  );
  const mod = assembler.parseWat(`${pageid}.wat`, renderWat(recipe.rows));
  mod.validate();
  const bytes = Buffer.from(mod.toBinary({}).buffer);
  mod.destroy();
  const output = await runWasm(bytes);
  if (!test.runs.length || test.runs.some((run) => run.stdout !== output)) {
    throw Error(`Unexpected output on ${pageid}`);
  }
  out.push(
    JSON.stringify(wasmEntry(recipe, test, bytes.toString('base64')).entry)
  );
}
if (selected.size) {
  throw Error('Missing controlled recipes');
}
writeFileSync(wasmFile, `${out.join('\n')}\n`);
