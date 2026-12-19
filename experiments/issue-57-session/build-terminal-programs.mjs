#!/usr/bin/env node
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { binaries } from './fixture-binaries.mjs';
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
    6452,
    417742,
    [
      '   ++++++++++      ++++++++++',
      '  /::::::::/|     /::::::::/|',
      ' /::::::::/ |    /::::::::/ |',
      '##########  |   ##########  |',
      '## |     | /    ## |    ##  |',
      '## |  +++++++   ## |    ##  |',
      '## | /:::::/|   ## |    ##  |',
      '## |/:::::/ |   ## |    ##  |',
      '##  ######  |   ## |    ##  |',
      '## +++++##  |   ## +++++##  |',
      '##/:::::##  /   ##/:::::##  /',
      '##::::::## /    ##::::::## /',
      '##########/     ##########/',
    ].join('\n'),
  ],
  [7349, 420483, 'Å A\u030a Ελληνικά 東京 🌍'],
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

// Use one statement per row in languages without multiline literals.
// Keep the bytes of a single string for the machine data sections.
function outputLines(id, template, message) {
  const marker = 'Hello world!';
  if (!message.includes('\n') || id === 'rocq') {
    return template.replace(marker, message);
  }
  if (id === 'nasm') {
    return template.replace(marker, message.replaceAll('\n', '", 10, "'));
  }
  if (
    [
      'arm64',
      'gas',
      'jvm',
      'cil',
      'lean',
      'swift@1',
      'lua',
      'lua@5.1',
      'nim',
      'zig',
      'typescript',
      'dart',
    ].includes(id)
  ) {
    return template.replace(marker, message.replaceAll('\n', '\\n'));
  }
  const rows = message.split('\n');
  return template
    .split('\n')
    .flatMap((line) =>
      line.includes(marker)
        ? rows.map((row) => line.replace(marker, row))
        : [line]
    )
    .join('\n');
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
      sources[id] = outputLines(id, template, message);
    }
  }
  sources['javascript@es5'] = outputLines(
    'javascript@es5',
    'console.log("Hello world!");\n',
    message
  );
  sources.llvm = greeting.sources.llvm
    .replace('[13 x i8]', `[${bytes.length + 1} x i8]`)
    .replace('Hello world!', encoded);
  sources.wat = moduleText(encoded);
  if (message.includes(escape) || message.includes('\x07')) {
    const octal = Array.from(
      bytes,
      (v) => `\\${v.toString(8).padStart(3, '0')}`
    );
    for (const id of ['swift', 'swift@1']) {
      sources[id] = sources[id]
        .replaceAll(escape, '\\u{1b}')
        .replaceAll('\x07', '\\u{7}');
    }
    sources.sql = `.print "${octal.join('')}"\n`;
  }
  if (bytes.length !== message.length) {
    sources['python@2'] = `# coding: utf-8\n${sources['python@2']}`;
  }
  return sources;
}

const catalog = await readCatalog();
const pages = process.argv.slice(2).filter((arg) => arg !== '--check');
assert.ok(
  pages.every((id) => tasks.some(([page]) => String(page) === id)),
  'Expected terminal task IDs'
);
for (const [pageid, revision, message] of tasks) {
  if (pages.length && !pages.includes(String(pageid))) {
    continue;
  }
  const task = catalog.find((t) => t.pageid === pageid);
  const sources = independentSources(message);
  const contract = {
    revision,
    source: message
      .split('\n')
      .map((line) => `console.log("${line}");\n`)
      .join(''),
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
