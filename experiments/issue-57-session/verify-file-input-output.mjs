import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  available,
  observeProgram,
} from '../../examples/programs/verify-native.mjs';
import { naturalLanguageIds } from '../../js/src/index.js';
import {
  assertBehavior,
  checkedTranslation,
  javascriptEngine,
  rustEngine,
  verifyPair,
  verifySource,
} from '../../scripts/check-rosetta.mjs';

const test = JSON.parse(
  await readFile(new URL('../../examples/rosetta/16.json', import.meta.url))
);
const [binary, phase = 'all'] = process.argv.slice(2);
if (!['all', 'sources', 'binaries', 'pinned', 'independent'].includes(phase)) {
  throw new Error(`Unknown file input/output phase ${phase}`);
}
// The pinned fixtures and the independent byte-order probes each compile
// three programs per managed target. Keep the aggregate phases for local use.
const pinned = ['all', 'binaries', 'pinned'].includes(phase);
const independent = ['all', 'binaries', 'independent'].includes(phase);
const engines =
  binary && binary !== '-'
    ? [javascriptEngine(), rustEngine(binary)]
    : [javascriptEngine()];

const translationOnly = process.env.UT_TRANSLATION_ONLY === '1';
const sources = { javascript: test.source, ...test.sources };
const natural = new Set(naturalLanguageIds());
const byteTargets = [
  'javascript',
  'javascript@es5',
  'typescript',
  'python',
  'python@2',
  'python@3.5',
  'python@3.12',
  'python@3.13',
  'rust',
  'java',
  'java@1.4',
  'lua',
  'lua@5.1',
  'php',
  'php@5',
  'cpp',
  'csharp',
  'csharp@5',
  'nim',
  'd',
  'dart',
  'julia',
  'go',
  'kotlin',
  'swift',
  ...(translationOnly || available('swiftc-1') ? ['swift@1'] : []),
  'scala',
  'scala@2.9',
  'groovy',
  'vb',
  'perl',
  'fortran',
  'pascal',
  'bash',
  'matlab',
  'gml',
  'sql',
  'zig',
  'ada',
  'c',
  'objc',
  'r',
  'lean',
  'rocq',
  'ruby',
  'wat',
  'nasm',
  'gas',
  'arm64',
  'llvm',
  'jvm',
  'cil',
];
const selected = process.env.ROSETTA_FILE_IO_TARGET;
if (selected && !byteTargets.includes(selected)) {
  throw new Error(`No native file-byte fixture for ${selected}`);
}
// The native job partitions by compiler family. The cross-language jobs
// partition by availability of the larger toolchains. Locally run the union.
const group = process.env.ROSETTA_FILE_IO_GROUP;
if (group && !['managed', 'other', 'standard', 'extended'].includes(group)) {
  throw new Error('Invalid byte I/O group');
}
function inGroup(target) {
  const [base] = target.split('@');
  if (group === 'standard' || group === 'extended') {
    return (
      (group === 'extended') ===
      ['lean', 'rocq', 'matlab', 'gml', 'zig'].includes(base)
    );
  }
  const managed = [
    'groovy',
    'kotlin',
    'scala',
    'csharp',
    'vb',
    'cil',
    'java',
    'jvm',
  ].includes(base);
  return !group || (group === 'managed') === managed;
}
const outputTargets = selected ? [selected] : byteTargets.filter(inGroup);
if (phase === 'sources' || phase === 'all') {
  const sourceCases = selected
    ? [[selected, sources[selected]]]
    : Object.entries(sources).filter(([target]) => inGroup(target));
  for (const [target, source] of sourceCases) {
    if (!translationOnly && target === 'swift@1' && !available('swiftc-1')) {
      for (const engine of engines) {
        verifySource(test, target, engine);
        const swift = checkedTranslation(
          engine,
          test.source,
          'javascript',
          target
        );
        const back = checkedTranslation(engine, swift, target, 'javascript');
        assertBehavior(observeProgram, back, 'javascript', test.runs);
      }
      console.log(
        'Checked Swift 1 ontology and recovered behavior, native compiler unavailable'
      );
      continue;
    }
    if (!natural.has(target)) {
      assertBehavior(observeProgram, source, target, test.runs);
    }
    for (const engine of engines) {
      verifyPair(test, target, engine);
      if (target !== 'javascript') {
        verifySource(test, target, engine);
      }
      console.log(
        `Verified File input/output for ${target} with ${engine.name}`
      );
    }
  }
}

if (pinned) {
  for (const [format, binaries] of Object.entries(test.binaries)) {
    assert.equal(binaries.length, test.runs.length);
    // Equal byte streams are one program. Validate it once per engine and
    // run every matching input independently on the same executable.
    for (const bytes of new Set(binaries)) {
      const sample = Buffer.from(bytes, 'base64');
      const runs = test.runs.filter((_, index) => binaries[index] === bytes);
      assertBehavior(observeProgram, sample, format, runs);
      for (const engine of engines) {
        for (const target of outputTargets) {
          const output = checkedTranslation(engine, sample, format, target);
          assertBehavior(observeProgram, output, target, runs);
          console.log(
            `Verified File input/output for ${format} (${runs.length} cases) to ${target} with ${engine.name}`
          );
        }
      }
    }
    console.log(`Verified native File input/output for ${format}`);
  }
}

if (pinned || independent) {
  const cases = [];
  if (pinned) {
    const javaRosetta = await readFile(
      new URL(
        '../../examples/rosetta/file-input-output/Main.java',
        import.meta.url
      ),
      'utf8'
    );
    cases.push(['pinned Java source', javaRosetta, 'java', test.runs]);
  }
  if (independent) {
    const jvmFileBytes = await readFile(
      new URL(
        '../../examples/programs/binary/JvmFileBytes.class',
        import.meta.url
      )
    );
    const javaFileBytes = await readFile(
      new URL(
        '../../examples/programs/binary/JvmFileBytes.java',
        import.meta.url
      ),
      'utf8'
    );
    const wasmFileBytes = await readFile(
      new URL(
        '../../examples/programs/binary/wasm-file-bytes.wasm',
        import.meta.url
      )
    );
    const octets = Buffer.from(Array.from({ length: 256 }, (_, byte) => byte));
    const alternate = Buffer.from([0xff, 0x00, 0x80]);
    const jvmRuns = [
      [octets, alternate],
      [Buffer.alloc(0), octets],
      [alternate, Buffer.alloc(0)],
    ].map(([input, replacement]) => ({
      files: {
        'input.bin': input,
        'replacement.bin': replacement,
        'stage.bin': 'stale',
        'output.bin': 'stale',
        'snapshot.bin': 'stale',
      },
      stdout: '',
      written: {
        'stage.bin': replacement,
        'output.bin': input,
        'snapshot.bin': replacement,
      },
    }));
    const wasmByteRuns = jvmRuns.map(({ files, written }) => ({
      files,
      stdout: '0',
      written: {
        'output.bin': files['replacement.bin'],
        'snapshot.bin': written['output.bin'],
      },
    }));
    cases.push(
      ['independent JVM file bytes', jvmFileBytes, 'jvm-class', jvmRuns],
      ['independent Java file bytes', javaFileBytes, 'java', jvmRuns],
      [
        'independent WebAssembly file bytes',
        wasmFileBytes,
        'wasm',
        wasmByteRuns,
      ]
    );
  }
  for (const [label, source, from, runs] of cases) {
    assertBehavior(observeProgram, source, from, runs);
    for (const engine of engines) {
      for (const target of outputTargets) {
        const output = checkedTranslation(engine, source, from, target);
        assertBehavior(observeProgram, output, target, runs);
        console.log(
          `Verified ${label} and ordered I/O to ${target} with ${engine.name}`
        );
      }
    }
  }
}

if (independent) {
  const mutateBytes = `import { readFileBytes, writeFileBytes } from "./common-library.mjs";
const contents = readFileBytes("input.bin");
contents[0] = 255;
writeFileBytes("output.bin", contents);
`;
  for (const engine of engines) {
    const run = {
      files: {
        'input.bin': Buffer.from([0, 128, 13]),
        'output.bin': 'stale',
        'common_library.m': "error('fixture file was executed');",
      },
      stdout: '',
      written: { 'output.bin': Buffer.from([255, 128, 13]) },
    };
    const writeLiteral = `import { writeFileBytes } from "./common-library.mjs";
writeFileBytes("output.bin", [0, 128, 255]);
`;
    for (const target of outputTargets.filter((id) =>
      ['c', 'objc', 'bash', 'matlab', 'gml', 'zig'].includes(id)
    )) {
      const source = mutateBytes.replace(
        'contents[0]',
        'console.log(contents.length);\ncontents[0]'
      );
      verifyPair({ source, runs: [{ ...run, stdout: '3\n' }] }, target, engine);
      for (const values of [[0, 128, 255], []]) {
        const literal = writeLiteral.replace(
          '[0, 128, 255]',
          JSON.stringify(values)
        );
        verifyPair(
          {
            source: literal,
            runs: [{ ...run, written: { 'output.bin': Buffer.from(values) } }],
          },
          target,
          engine
        );
      }
      const bad = engine.translate(
        writeLiteral.replace('255', '256'),
        'javascript',
        target
      );
      if (!translationOnly) {
        assert.throws(() => observeProgram(bad, target, run));
      }
      console.log(
        `Verified file lengths, mutations and byte ranges for ${target} with ${engine.name}`
      );
    }
    if (!inGroup('wat')) {
      continue;
    }
    verifyPair({ source: mutateBytes, runs: [run] }, 'wat', engine);
    verifyPair(
      {
        source: writeLiteral,
        runs: [
          { ...run, written: { 'output.bin': Buffer.from([0, 128, 255]) } },
        ],
      },
      'wat',
      engine
    );
    const invalid = engine.translate(
      writeLiteral.replace('255', '256'),
      'javascript',
      'wat'
    );
    if (!translationOnly) {
      assert.throws(
        () => observeProgram(invalid, 'wat', run),
        /byte.*integer|integer.*byte/i
      );
    }
    console.log(
      `Verified mutable and literal WebAssembly byte arrays with ${engine.name}`
    );
  }
}

if (independent && inGroup('wat')) {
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
}
