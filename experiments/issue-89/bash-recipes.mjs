// Exercise independent Bash inputs with values outside the pinned runs.
import { readFileSync } from 'node:fs';
import { bashSource } from '../../examples/rosetta/priority/bash.mjs';
import { controlledFile } from '../../examples/rosetta/priority/controlled.mjs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  checkedTranslation,
  fixtureObserver,
  javascriptEngine,
} from '../../scripts/check-rosetta.mjs';

const args = ['', 'two words', '*', '$HOME', 'a\nb'];
const binary = { base64: Buffer.from([0, 10, 255, 128, 0]).toString('base64') };
const text = 'Δ\0🌱\r\n\n';
const cases = new Map([
  [403, { args, stdout: args.map((arg) => `${arg}\n`).join('') }],
  [439, { input: '17\r\n5\n', stdout: '22\n0\n' }],
  [2330, { stdout: '1\n0\n0\n1\n' }],
  [6175, { input: 'aa🌱\na🌱a\nabc\n', stdout: 'aa🌱\nabc\n' }],
  [
    7194,
    {
      files: { 'message.bin': binary },
      written: { 'copy.bin': binary },
      stdout: '',
    },
  ],
  [
    10848,
    {
      files: { 'input.txt': text },
      written: { 'output.txt': text },
      stdout: '',
    },
  ],
]);
const engine = javascriptEngine();
const observe = fixtureObserver();
for (const line of readFileSync(controlledFile, 'utf8').trimEnd().split('\n')) {
  const { pageid, rows } = JSON.parse(line);
  if (!cases.has(pageid)) {
    continue;
  }
  const source = bashSource(rows);
  const js = checkedTranslation(engine, source, 'bash', 'javascript');
  const runs = [cases.get(pageid)];
  assertBehavior(observeProgram, source, 'bash', runs);
  assertBehavior(observe, js, 'javascript', runs);
  cases.delete(pageid);
}
if (cases.size) {
  throw new Error('Missing controlled Bash recipe');
}
