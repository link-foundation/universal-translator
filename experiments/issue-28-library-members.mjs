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
const shadowed = `
function abs(value) { return value; }
function len(value) { return 12; }
const values = [1, 2, 3];
console.log(Math.abs(-4), abs(-4), 'a😀'.length, values.length, len(values));
`;
assert.equal(
  execFileSync('python3', ['-'], {
    input: translator.translate(shadowed, 'javascript', 'python'),
    encoding: 'utf8',
  }),
  '4 -4 3 3 12\n'
);
console.log('JavaScript and its Python translation both printed 4, 3, 3.');
