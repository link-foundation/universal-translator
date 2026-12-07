import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import task from '../examples/rosetta/564.json' with { type: 'json' };
import { observeProgram } from '../examples/programs/verify-native.mjs';
import { rustEngine } from '../scripts/check-rosetta.mjs';

const args = process.argv.slice(2);
const [rustBinary] = args.filter((arg) => arg !== '--native-binaries');
const baselineModule = process.env.BASELINE_TRANSLATOR_MODULE;
const { checkEquivalence, createTranslator } = await import(
  baselineModule
    ? pathToFileURL(resolve(baselineModule)).href
    : '../js/src/index.js'
);
const [run] = task.runs;
const translator = createTranslator();
const programs = [
  ['source', 'javascript', task.source],
  [
    'JavaScript engine',
    'python',
    translator.translate(task.source, 'javascript', 'python', {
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
function checkOutput(engine, stdout) {
  if (stdout !== run.stdout) {
    throw new Error(`${engine} printed ${JSON.stringify(stdout)}`);
  }
  console.log(`${engine} printed ${stdout.trim().split('\n').join(' ')}`);
}

for (const [engine, language, program] of programs) {
  checkOutput(engine, observeProgram(program, language, run).stdout);
}

if (args.includes('--native-binaries')) {
  for (const [label, format] of [
    ['native WebAssembly', 'wasm'],
    ['native JVM', 'jvm-class'],
  ]) {
    const bytes = Buffer.from(task.binaries[format][0], 'base64');
    checkOutput(label, observeProgram(bytes, format, run).stdout);
  }

  const wasm = Buffer.from(task.binaries.wasm[0], 'base64');
  const rust = rustBinary ? rustEngine(rustBinary) : null;
  for (const target of ['javascript', 'python']) {
    const result = checkEquivalence(translator, {
      source: wasm,
      from: 'wasm',
      to: target,
    });
    if (!result.equivalent) {
      throw new Error(
        `The WebAssembly translation to ${target} differs: ${JSON.stringify(result.differences)}`
      );
    }
    checkOutput(
      `JavaScript engine, WebAssembly to ${target}`,
      observeProgram(result.translation, target, run).stdout
    );
    if (rust) {
      const output = rust.translate(wasm, 'wasm', target);
      rust.assertMeaning(wasm, output, 'wasm', target);
      checkOutput(
        `Rust engine, WebAssembly to ${target}`,
        observeProgram(output, target, run).stdout
      );
    }
  }
}
