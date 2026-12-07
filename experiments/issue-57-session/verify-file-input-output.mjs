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
    const sample = Buffer.from(bytes, 'base64');
    const runs = [test.runs[index]];
    assertBehavior(observeProgram, sample, format, runs);
    if (format === 'wasm') {
      for (const engine of engines) {
        const output = engine.binary(sample, format);
        engine.assertMeaning(sample, output, format);
        assertBehavior(observeProgram, output, 'javascript', runs);
        console.log(
          `Verified File input/output for ${format} case ${index + 1} with ${engine.name}`
        );
      }
    }
  }
  console.log(`Verified native File input/output for ${format}`);
}

const wasmHostIo = await readFile(
  new URL('../../examples/programs/binary/wasm-host-io.wasm', import.meta.url)
);
const wasmRuns = [
  {
    input: 'café\u0000🌍\r\n',
    files: { 'input.txt': 'before\u0000😀', 'output.txt': 'stale' },
    stdout: '0café\u0000🌍|before\u0000😀-3',
    written: { 'output.txt': 'café\u0000🌍' },
  },
];
assertBehavior(observeProgram, wasmHostIo, 'wasm', wasmRuns);
for (const engine of engines) {
  const output = engine.binary(wasmHostIo, 'wasm');
  engine.assertMeaning(wasmHostIo, output, 'wasm');
  assertBehavior(observeProgram, output, 'javascript', wasmRuns);
  console.log(
    `Verified WebAssembly text handles, write return value and I/O order with ${engine.name}`
  );
}

const luaLineCases = [
  {
    source: String.raw`console.log("caf\u00E9\u00005\uD83C\uDF0D"); console.log("\\u00E9");`,
    runs: [{ stdout: 'café\u00005🌍\n\\u00E9\n' }],
  },
  {
    source: `import { readLine } from "./common-library.mjs";
console.log(readLine());
console.log(readLine());
console.log(readLine());
console.log(readLine());`,
    runs: [
      { input: 'café\u0000\r\n\nlast\r', stdout: 'café\u0000\n\nlast\r\n\n' },
    ],
  },
  {
    source: `import { readFileLines } from "./common-library.mjs";
const lines = readFileLines("input.txt");
for (const line of lines) {
  console.log(line);
}`,
    runs: [
      {
        files: { 'input.txt': '\nfirst\r\n\r\ncafé\u0000\r\nlast\r' },
        stdout: '\nfirst\n\ncafé\u0000\nlast\r\n',
      },
      { files: { 'input.txt': '' }, stdout: '' },
      { files: { 'input.txt': '\r\n' }, stdout: '\n' },
    ],
  },
];
for (const edition of ['lua', 'lua@5.1']) {
  assertBehavior(
    observeProgram,
    `local common_library = require("common_library")
local lines = common_library.read_file_lines("input.txt")
io.write(common_library.read_line(), "|", lines[1], "\\n")`,
    edition,
    [
      {
        input: 'stdin\u0000bytes\r\n',
        files: { 'input.txt': 'file\u0000bytes\r\n' },
        stdout: 'stdin\u0000bytes|file\u0000bytes\n',
      },
    ]
  );
  for (const engine of engines) {
    for (const lineCase of luaLineCases) {
      verifyPair(lineCase, edition, engine);
    }
    console.log(
      `Verified stdin and file lines for ${edition} with ${engine.name}`
    );
  }
}
