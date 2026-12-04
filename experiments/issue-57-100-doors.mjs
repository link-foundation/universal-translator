import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import task from '../examples/rosetta/564.json' with { type: 'json' };
import { observeProgram } from '../examples/programs/verify-native.mjs';

const [rustBinary] = process.argv.slice(2);
const baselineModule = process.env.BASELINE_TRANSLATOR_MODULE;
const { createTranslator } = await import(
  baselineModule
    ? pathToFileURL(resolve(baselineModule)).href
    : '../js/src/index.js'
);
const [run] = task.runs;
const programs = [
  ['source', 'javascript', task.source],
  [
    'JavaScript engine',
    'python',
    createTranslator().translate(task.source, 'javascript', 'python', {
      mode: 'literal',
    }),
  ],
];
if (rustBinary) {
  programs.push([
    'Rust engine',
    'python',
    execFileSync(
      rustBinary,
      [
        'translate',
        'javascript',
        'python',
        '-',
        '--mode',
        'literal',
        '--all-or-nothing',
      ],
      { encoding: 'utf8', input: task.source }
    ),
  ]);
}
for (const [engine, language, program] of programs) {
  const { stdout } = observeProgram(program, language, run);
  if (stdout !== run.stdout) {
    throw new Error(`${engine} printed ${JSON.stringify(stdout)}`);
  }
  console.log(`${engine} printed ${stdout.trim().split('\n').join(' ')}`);
}
