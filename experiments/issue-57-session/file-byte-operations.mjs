import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { csharpFileBytesPrefix } from '../../js/src/formal/io.js';
import {
  javascriptEngine,
  rustEngine,
  verifyPair,
} from '../../scripts/check-rosetta.mjs';

const source = readFileSync(
  new URL(
    '../../examples/programs/library/copy-file-bytes.js',
    import.meta.url
  ),
  'utf8'
);
const translationOnly = process.env.UT_TRANSLATION_ONLY === '1';
const samples = [
  Buffer.from(Array.from({ length: 256 }, (_, byte) => byte)),
  Buffer.alloc(0),
];
const rSamples = [...samples, Buffer.concat(Array(257).fill(samples[0]))];
const engines = [javascriptEngine()];
if (process.argv[2]) {
  engines.push(rustEngine(process.argv[2]));
}

for (const engine of engines) {
  for (const target of [
    'javascript',
    'javascript@es5',
    'typescript',
    'python',
    'python@2',
    'rust',
    'lua',
    'lua@5.1',
    'ruby',
    'java',
    'php',
    'php@5',
    'cpp',
    'csharp',
    'csharp@5',
    'nim',
    'd',
    'dart',
    'julia',
    'vb',
    'scala',
    'scala@2.9',
    'groovy',
    'kotlin',
    'go',
    'swift',
    'perl',
    'fortran',
    'pascal',
    'bash',
    'ada',
    'c',
    'objc',
    'r',
  ]) {
    const translated = engine.translate(source, 'javascript', target);
    engine.assertMeaning(source, translated, 'javascript', target);
    if (translationOnly) {
      continue;
    }
    for (const bytes of target === 'r' ? rSamples : samples) {
      const { stdout, files } = observeProgram(translated, target, {
        files: {
          'input.bin': bytes,
          'output.bin': Buffer.alloc(512, 0x5a),
          'common_library.php': '<?php echo "fixture file was executed";',
          'common_library.pl': 'die "fixture file was executed";',
          'common-library.cjs': 'throw Error("fixture file was executed");',
          'common_library.R': 'stop("fixture file was executed")',
          'common_library.sh': 'exit 1',
        },
        written: ['output.bin'],
      });
      assert.equal(stdout, '');
      assert.deepEqual(files, [['output.bin', bytes]]);
    }
    console.log(`PASS ${engine.name} byte file operations to ${target}`);
  }
  verifyPair(
    {
      source: '// Keep the program comment.\nconsole.log("café 🌍");',
      runs: [{ stdout: 'café 🌍\n' }],
    },
    'python@2',
    engine
  );
  console.log(`PASS ${engine.name} emitted UTF-8 Python 2 source`);
}

// The remaining probes exercise native library failures only.
if (translationOnly) {
  process.exit(0);
}
for (const target of ['python', 'python@2']) {
  const invalidPythonWrite = `from common_library import write_file_bytes
try:
    write_file_bytes("output.bin", [0, 256])
except ValueError:
    print("invalid byte")
`;
  const { stdout, files } = observeProgram(invalidPythonWrite, target, {
    files: { 'output.bin': Buffer.from([255, 0]) },
    written: ['output.bin'],
  });
  assert.equal(stdout, 'invalid byte\n');
  assert.deepEqual(files, [['output.bin', Buffer.from([255, 0])]]);
  console.log(`PASS ${target} rejected invalid bytes before writing`);
}

for (const target of ['php', 'php@5']) {
  for (const [contents, error] of [
    ['array(0, 256)', 'RangeException'],
    ['array(0, 2 => 128)', 'RangeException'],
    ['"octets"', 'InvalidArgumentException'],
  ]) {
    const source = `<?php
require_once __DIR__ . '/common_library.php';
try {
    writeFileBytes('output.bin', ${contents});
} catch (Exception $error) {
    echo get_class($error);
}
`;
    const { stdout, files } = observeProgram(source, target, {
      files: { 'output.bin': Buffer.from([255, 0]) },
      written: ['output.bin'],
    });
    assert.equal(stdout, error);
    assert.deepEqual(files, [['output.bin', Buffer.from([255, 0])]]);
  }
  console.log(`PASS ${target} rejected invalid bytes before writing`);
}

const invalidEs5Write = `var utCommon = require('./common-library.cjs');
[-1, 256, 1.5, '7', NaN].forEach(function (value) {
    try {
        utCommon.writeFileBytes('output.bin', [0, value]);
    } catch (error) {
        console.log(error.name);
    }
});
`;
const invalidEs5 = observeProgram(invalidEs5Write, 'javascript@es5', {
  files: { 'output.bin': Buffer.from([255, 0]) },
  written: ['output.bin'],
});
assert.equal(invalidEs5.stdout, 'RangeError\n'.repeat(5));
assert.deepEqual(invalidEs5.files, [['output.bin', Buffer.from([255, 0])]]);
console.log('PASS javascript@es5 rejected invalid bytes before writing');

const invalidCppWrite = `#include "common_library.hpp"
int main() {
    try {
        write_file_bytes("output.bin", {0, 256});
    } catch (const std::out_of_range &) {
        print_line("invalid byte");
    }
}
`;
const { stdout, files } = observeProgram(invalidCppWrite, 'cpp', {
  files: { 'output.bin': Buffer.from([255, 0]) },
  written: ['output.bin'],
});
assert.equal(stdout, 'invalid byte\n');
assert.deepEqual(files, [['output.bin', Buffer.from([255, 0])]]);
console.log('PASS cpp rejected invalid bytes before writing');

const invalidCsharpWrite = `class Program
{
    static void Main()
    {
        foreach (int invalid in new int[] { -1, 256 })
        {
            try
            {
                ${csharpFileBytesPrefix}WriteFileBytes("output.bin", new int[] { 0, invalid });
            }
            catch (System.ArgumentOutOfRangeException)
            {
                CommonLibrary.PrintLine("invalid byte");
            }
        }
    }
}
`;
for (const target of ['csharp', 'csharp@5']) {
  const { stdout, files } = observeProgram(invalidCsharpWrite, target, {
    files: { 'output.bin': Buffer.from([255, 0]) },
    written: ['output.bin'],
  });
  assert.equal(stdout, 'invalid byte\ninvalid byte\n');
  assert.deepEqual(files, [['output.bin', Buffer.from([255, 0])]]);
  console.log(`PASS ${target} rejected invalid bytes before writing`);
}

const invalidNimWrite = `import common_library

try:
  writeFileBytes("output.bin", @[0, 256])
except ValueError:
  echo "invalid byte"
`;
const invalidNim = observeProgram(invalidNimWrite, 'nim', {
  files: { 'output.bin': Buffer.from([255, 0]) },
  written: ['output.bin'],
});
assert.equal(invalidNim.stdout, 'invalid byte\n');
assert.deepEqual(invalidNim.files, [['output.bin', Buffer.from([255, 0])]]);
console.log('PASS nim rejected invalid bytes before writing');

const invalidDWrite = `import common_library;

void main() {
    try {
        writeFileBytes("output.bin", [0, 256]);
    } catch (Exception error) {
        printLine(error.msg);
    }
}
`;
const invalidD = observeProgram(invalidDWrite, 'd', {
  files: { 'output.bin': Buffer.from([255, 0]) },
  written: ['output.bin'],
});
assert.equal(invalidD.stdout, 'File bytes must be integers from 0 to 255\n');
assert.deepEqual(invalidD.files, [['output.bin', Buffer.from([255, 0])]]);
console.log('PASS d rejected invalid bytes before writing');

const invalidDartWrite = `import 'common_library.dart';

void main() {
  final contents = readFileBytes('output.bin');
  contents[0] = 256;
  try {
    writeFileBytes('output.bin', contents);
  } on RangeError {
    printLine('invalid byte');
  }
}
`;
const invalidDart = observeProgram(invalidDartWrite, 'dart', {
  files: { 'output.bin': Buffer.from([255, 0]) },
  written: ['output.bin'],
});
assert.equal(invalidDart.stdout, 'invalid byte\n');
assert.deepEqual(invalidDart.files, [['output.bin', Buffer.from([255, 0])]]);
console.log('PASS dart rejected invalid bytes before writing');

const invalidJuliaWrite = `include("common_library.jl")

contents = read_file_bytes("output.bin")
contents[1] = 256
try
    write_file_bytes("output.bin", contents)
catch error
    error isa InexactError || rethrow()
    print_line("invalid byte")
end
`;
const invalidJulia = observeProgram(invalidJuliaWrite, 'julia', {
  files: { 'output.bin': Buffer.from([255, 0]) },
  written: ['output.bin'],
});
assert.equal(invalidJulia.stdout, 'invalid byte\n');
assert.deepEqual(invalidJulia.files, [['output.bin', Buffer.from([255, 0])]]);
console.log('PASS julia rejected invalid bytes before writing');

const invalidRWrite = `source(Sys.getenv("UT_R_COMMON_LIBRARY", "common_library.R"))

contents <- read_file_bytes("output.bin")
contents[1] <- 256L
tryCatch(
  write_file_bytes("output.bin", contents),
  error = function(error) print_line(conditionMessage(error))
)
`;
const invalidR = observeProgram(invalidRWrite, 'r', {
  files: { 'output.bin': Buffer.from([255, 0]) },
  written: ['output.bin'],
});
assert.equal(invalidR.stdout, 'File bytes must be integers from 0 to 255\n');
assert.deepEqual(invalidR.files, [['output.bin', Buffer.from([255, 0])]]);
console.log('PASS r rejected invalid bytes before writing');
