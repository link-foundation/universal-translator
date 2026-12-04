import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import task from '../examples/rosetta/564.json' with { type: 'json' };
import { runWasm } from '../examples/programs/run-wasm.mjs';
import { observeProgram } from '../examples/programs/verify-native.mjs';

const args = process.argv.slice(2);
const [rustBinary] = args.filter((arg) => arg !== '--native-binaries');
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
  const wasm = Buffer.from(task.binaries.wasm[0], 'base64');
  checkOutput('native WebAssembly', await runWasm(wasm));

  const directory = mkdtempSync(join(tmpdir(), 'rosetta-canonical-jvm-'));
  try {
    writeFileSync(
      join(directory, 'Main.class'),
      Buffer.from(task.binaries['jvm-class'][0], 'base64')
    );
    checkOutput(
      'native JVM',
      execFileSync('java', ['-cp', directory, 'Main'], {
        encoding: 'utf8',
        timeout: 10_000,
      })
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
