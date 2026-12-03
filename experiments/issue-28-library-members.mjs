import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createTranslator } from '../js/src/index.js';

const translator = createTranslator();
const source = readFileSync(
  new URL('../examples/programs/library-member-resolution.js', import.meta.url),
  'utf8'
);
const meta = translator.toMeta(source, 'javascript');
const output = translator.translate(source, 'javascript', 'python');
assert.match(JSON.stringify(meta), /AbsoluteValue/u);
assert.match(JSON.stringify(meta), /TextUtf16Length/u);
assert.doesNotMatch(output, /Math\.abs/u);
assert.throws(
  () =>
    translator.translate(
      'const values = [1];\nvalues.missing();',
      'javascript',
      'python'
    ),
  /values\.missing/u
);
const expected = '4\n3\n3\n';
assert.equal(
  execFileSync(process.execPath, ['-'], { input: source, encoding: 'utf8' }),
  expected
);
assert.equal(
  execFileSync('python3', ['-'], { input: output, encoding: 'utf8' }),
  expected
);
console.log('JavaScript and its Python translation both printed 4, 3, 3.');
