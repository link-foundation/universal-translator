// Issue 23: a program that prints reals, written in Fortran, Pascal, Ada and
// Lean and read back. The routine that prints a real is dropped by the reader,
// so each target gives back the JavaScript program it was written from, and
// writing what was read in the same target gives the same text again.
//
//   node experiments/issue-23-round-trip.mjs <file.js> [language ...]
import { readFileSync } from 'node:fs';
import { createTranslator } from '../js/src/index.js';

const [file, ...named] = process.argv.slice(2);
const targets = named.length ? named : ['fortran', 'pascal', 'ada', 'lean'];
const translator = createTranslator();
const source = readFileSync(file, 'utf8');
const direct = translator.translate(source, 'javascript', 'javascript');
for (const target of targets) {
  const written = translator.translate(source, 'javascript', target);
  const back = translator.translate(written, target, 'javascript');
  const again = translator.translate(written, target, target);
  console.log(
    `${target}: ${again === written ? 'same' : 'DIFFERENT'} text when read and written again, ${back === direct ? 'same' : 'DIFFERENT'} JavaScript`
  );
  if (process.env.SHOW && again !== written) {
    console.log(again);
  }
  if (process.env.SHOW) {
    console.log(back);
  }
}
if (process.env.SHOW) {
  console.log(direct);
}
