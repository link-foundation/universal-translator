import { readFile } from 'node:fs/promises';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
  verifyPair,
  verifySource,
} from '../../scripts/check-rosetta.mjs';

const test = JSON.parse(
  await readFile(new URL('../../examples/rosetta/16.json', import.meta.url))
);
const binary = process.argv[2];
const engines = binary
  ? [javascriptEngine(), rustEngine(binary)]
  : [javascriptEngine()];

const sources = { javascript: test.source, ...test.sources };
for (const [target, source] of Object.entries(sources)) {
  assertBehavior(observeProgram, source, target, test.runs);
  for (const engine of engines) {
    verifyPair(test, target, engine);
    if (target !== 'javascript') {
      verifySource(test, target, engine);
    }
    console.log(`Verified File input/output for ${target} with ${engine.name}`);
  }
}
for (const [format, binaries] of Object.entries(test.binaries)) {
  for (const [index, bytes] of binaries.entries()) {
    assertBehavior(observeProgram, Buffer.from(bytes, 'base64'), format, [
      test.runs[index],
    ]);
  }
  console.log(`Verified native File input/output for ${format}`);
}
