import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { observeProgram } from '../../examples/programs/verify-native.mjs';

const cli = fileURLToPath(
  new URL('../../bin/universal-translator.js', import.meta.url)
);
const commands = [['JavaScript', process.execPath, [cli]]];
if (process.argv[2]) {
  commands.push(['Rust', process.argv[2], []]);
}

const line = 'console.log("café");\n';
const examples = [
  ['reverse-a-string', '\u0301e😀a\n'],
  ['substring', '😀e\u0301\na😀\n\n'],
  ['string-comparison', '1\n-1\n0\n1\n'],
  ['palindrome-detection', 'yes\nno\nyes\n'],
  ['count-occurrences-of-a-substring', '2\n2\n0\n'],
];
const cases = [
  ...examples.map(([name, expected]) => [
    name,
    readFileSync(
      new URL(`../../examples/programs/${name}.js`, import.meta.url),
      'utf8'
    ),
    ['--check-equivalence'],
    expected,
  ]),
  ['source layout', `\n\n\n// number\n${line}`, [], 'café\n'],
  [
    'partial recovery',
    `${line}invalid @ token\nconsole.log("été");\n`,
    [],
    'café\nété\n',
  ],
  ['fragment', line, ['--fragment'], 'café\n'],
  [
    'translated comments',
    '// number\nlet x = 1;\nconsole.log(x);\n',
    ['--comment-language', 'russian'],
    '1\n',
  ],
];

for (const [engine, command, prefix] of commands) {
  for (const [name, input, flags, expected] of cases) {
    const source = execFileSync(
      command,
      [...prefix, 'translate', 'javascript', 'python@2', '-', ...flags],
      { input, encoding: 'utf8' }
    );
    const { stdout } = observeProgram(source, 'python@2', {});
    assert.equal(stdout, expected);
    console.log(`PASS ${engine} Python 2 ${name} ${JSON.stringify(stdout)}`);
  }
}
