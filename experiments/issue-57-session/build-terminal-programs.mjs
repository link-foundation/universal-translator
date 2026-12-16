#!/usr/bin/env node
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { assembleWat } from '../../examples/programs/run-wasm.mjs';
import greeting from '../../examples/rosetta/19.json' with { type: 'json' };
import { readCatalog } from '../../scripts/rosetta-catalog.mjs';
import { caseProblems } from '../../scripts/check-rosetta.mjs';

// The independently written Hello world/Text programs supply the native
// output statements. No translator output participates in fixture generation.
const escape = '\x1b';
const csi = `${escape}[`;
const tasks = [
  [5908, 414173, `${csi}2J${csi}H`],
  [5909, 420338, `${csi}6;3HHello`],
  [5994, 415095, '\x07'],
  [6076, 420915, `${csi}?25l${csi}?25h`],
  [6077, 415091, '£'],
  [6078, 415093, `${csi}7mreverse${csi}0m normal`],
  [
    7753,
    417718,
    `${
      [31, 32, 33, 34, 35, 36].map((n) => `${csi + n}mcolour`).join(' ') + csi
    }0m`,
  ],
];

function moduleText(bytes) {
  return `(module
  (import "env" "print_text" (func $print (param i32 i32)))
  (import "env" "print_newline" (func $newline))
  (memory (export "memory") 1)
  (data (i32.const 16) "${bytes}")
  (func (export "main")
    i32.const 16
    i32.const ${bytes.length / 3}
    call $print
    call $newline
  )
)
`;
}

function independentSources(message) {
  const sources = {};
  const bytes = Buffer.from(message);
  const encoded = Array.from(
    bytes,
    (byte) => `\\${byte.toString(16).padStart(2, '0')}`
  ).join('');
  const alias = {
    'csharp@5': 'csharp',
    'lua@5.1': 'lua',
    'php@5': 'php',
    'python@3.5': 'python',
    'python@3.12': 'python',
    'python@3.13': 'python',
    'scala@2.9': 'scala',
  };
  for (const [id, program] of Object.entries(greeting.sources)) {
    const template = greeting.sources[alias[id]] ?? program;
    if (template.includes('Hello world!')) {
      sources[id] = template.replace('Hello world!', message);
    }
  }
  sources['javascript@es5'] = `console.log("${message}");\n`;
  sources.llvm = greeting.sources.llvm
    .replace('[13 x i8]', `[${bytes.length + 1} x i8]`)
    .replace('Hello world!', encoded);
  sources.wat = moduleText(encoded);
  if (message.includes(escape) || message.includes('\x07')) {
    const octal = Array.from(
      bytes,
      (v) => `\\${v.toString(8).padStart(3, '0')}`
    );
    sources.sql = `.print "${octal.join('')}"\n`;
  }
  if (bytes.length !== message.length) {
    sources['python@2'] = `# coding: utf-8\n${sources['python@2']}`;
  }
  return sources;
}

async function binaries(sources) {
  const dir = await mkdtemp(join(tmpdir(), 'ut-terminal-'));
  try {
    const java = join(dir, 'Main.java');
    const wat = join(dir, 'terminal.wat');
    await writeFile(java, sources.java);
    await writeFile(wat, sources.wat);
    execFileSync(process.env.JAVAC || 'javac', [
      '--release',
      '8',
      '-encoding',
      'UTF-8',
      '-g:none',
      '-d',
      dir,
      java,
    ]);
    return {
      wasm: [assembleWat(wat).toString('base64')],
      'jvm-class': [
        (await readFile(join(dir, 'Main.class'))).toString('base64'),
      ],
    };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

const catalog = await readCatalog();
for (const [pageid, revision, message] of tasks) {
  const task = catalog.find((t) => t.pageid === pageid);
  const sources = independentSources(message);
  const contract = {
    revision,
    source: `console.log("${message}");\n`,
    sources,
    runs: [{ stdout: `${message}\n` }],
    binaries: await binaries(sources),
  };
  assert.deepEqual(caseProblems(contract, task), []);
  const path = new URL(
    `../../examples/rosetta/${pageid}.json`,
    import.meta.url
  );
  if (process.argv.includes('--check')) {
    assert.deepEqual(JSON.parse(await readFile(path)), contract);
  } else {
    await writeFile(path, `${JSON.stringify(contract, null, 2)}\n`);
  }
  console.log(pageid, task.title);
}
