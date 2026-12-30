// node experiments/issue-89/build-wasm-inputs.mjs
// Only reviewed, deterministic programs. WABT assembles the input, independently
// of either translator. Never substitute the expected output into a module.
import { binarySelection } from './binary-selection.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import { Buffer } from 'node:buffer';
import wabt from 'wabt';
import {
  assertBehavior,
  fixtureObserver,
} from '../../scripts/check-rosetta.mjs';
import { profiles } from '../../examples/rosetta/priority/verified-recipes.mjs';
import { renderStackWat } from '../../examples/rosetta/priority/wasm-stack.mjs';
import { runWasm } from '../../examples/programs/run-wasm.mjs';
import { controlledFile } from '../../examples/rosetta/priority/controlled.mjs';
import {
  renderWat,
  wasmEntry,
  wasmFile,
} from '../../examples/rosetta/priority/wasm-inputs.mjs';

const selected = new Set([
  250, 272, 401, 402, 423, 424, 451, 552, 634, 889, 1018, 1090, 1141, 1180,
  1203, 1390, 1454, 1595, 1667, 1778, 1952, 1975, 2301, 2312, 2330, 2337, 2469,
  2564, 2758, 3001, 3171, 3847, 5320, 5321, 6120, 6124, 6183, 6296, 6436, 6441,
  6587, 6763, 6821, 6990, 7032, 7183, 7241, 7255, 7293, 7361, 7385, 7414, 7530,
  7853, 7921, 7984, 7988, 8009, 8194, 8195, 8314, 8353, 8617, 8727, 9292, 9295,
  9524, 9625, 9670, 9712, 9740, 9741, 9850, 10038, 10065, 10078, 10143, 10165,
  10175, 10176, 10179, 10203, 10223, 10285, 10409, 10589, 10608, 10834, 10882,
  11108, 11417, 11503, 11579, 11581, 11612, 11893, 11937, 12027, 12164, 12254,
  12398, 12412, 12478, 12495, 12630, 12639, 12643, 12735, 12802, 12964, 13068,
  13091, 13299, 13492, 13556, 13563, 13569, 13582, 13641, 13653, 13690, 13804,
  13886, 13967, 13979, 13998, 14027, 14103, 14162, 14232, 14298, 14299, 14340,
  18063, 18173, 18181, 18433, 18527, 18610, 18628, 18653, 18693, 20275, 20283,
  20284, 21051, 21361, 21712, 22666,
]);
// Retain the original structured modules unchanged. Use the same reviewed
// machine pages as the assembly profiles for the linear-memory modules.
const stackPages = new Set(
  profiles.jvm.reviewed.filter((id) => !selected.has(id))
);
const assembler = await wabt();
const selection = binarySelection(wasmFile);
const pages = [];
const out = [];
for (const line of readFileSync(controlledFile, 'utf8').trimEnd().split('\n')) {
  const recipe = JSON.parse(line);
  const { pageid } = recipe;
  const layout = stackPages.delete(pageid) ? 'stack' : undefined;
  if (!layout && !selected.delete(pageid)) {
    continue;
  }
  pages.push(pageid);
  if (!selection.needsBuild(pageid)) {
    continue;
  }
  const test = JSON.parse(
    readFileSync(new URL(`../${pageid}.json`, controlledFile), 'utf8')
  );
  const render = layout ? renderStackWat : renderWat;
  const mod = assembler.parseWat(`${pageid}.wat`, render(recipe.rows));
  mod.validate();
  const bytes = Buffer.from(mod.toBinary({}).buffer);
  mod.destroy();
  if (!test.runs.length) {
    throw Error(`Missing observations on ${pageid}`);
  }
  if (layout) {
    assertBehavior(fixtureObserver(), bytes, 'wasm', test.runs);
  } else {
    const output = await runWasm(bytes);
    if (test.runs.some((run) => run.stdout !== output)) {
      throw Error(`Unexpected output on ${pageid}`);
    }
  }
  out.push(
    JSON.stringify(
      wasmEntry(recipe, test, bytes.toString('base64'), layout).entry
    )
  );
}
if (selected.size || stackPages.size) {
  throw Error('Missing controlled recipes');
}
writeFileSync(wasmFile, selection.manifest(out, pages));
