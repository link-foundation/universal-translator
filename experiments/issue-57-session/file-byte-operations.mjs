import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { javascriptEngine, rustEngine } from '../../scripts/check-rosetta.mjs';

const source = readFileSync(
  new URL(
    '../../examples/programs/library/copy-file-bytes.js',
    import.meta.url
  ),
  'utf8'
);
const samples = [
  Buffer.from(Array.from({ length: 256 }, (_, byte) => byte)),
  Buffer.alloc(0),
];
const engines = [javascriptEngine()];
if (process.argv[2]) {
  engines.push(rustEngine(process.argv[2]));
}

for (const engine of engines) {
  for (const target of [
    'javascript',
    'typescript',
    'python',
    'rust',
    'lua',
    'lua@5.1',
    'ruby',
    'java',
  ]) {
    const translated = engine.translate(source, 'javascript', target);
    engine.assertMeaning(source, translated, 'javascript', target);
    for (const bytes of samples) {
      const { stdout, files } = observeProgram(translated, target, {
        files: {
          'input.bin': bytes,
          'output.bin': Buffer.alloc(512, 0x5a),
        },
        written: ['output.bin'],
      });
      assert.equal(stdout, '');
      assert.deepEqual(files, [['output.bin', bytes]]);
    }
    console.log(`PASS ${engine.name} byte file operations to ${target}`);
  }
  for (const target of ['javascript@es5', 'python@2']) {
    assert.throws(
      () => engine.translate(source, 'javascript', target),
      /file-bytes/u
    );
  }
}
