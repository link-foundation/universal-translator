import { readFileSync } from 'node:fs';
import { runWasm, runWat } from '../run-wasm.mjs';

const [, , file, fixture, ...args] = process.argv;
const options = {
  args: [file, ...args],
  randomDraws: JSON.parse(fixture),
  sink: (text) => process.stdout.write(text),
};
if (file.endsWith('.wasm')) {
  await runWasm(readFileSync(file), options);
} else {
  await runWat(file, options);
}
