import { translationOnly } from './translation-only.js';
import { describe, it } from 'test-anywhere';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { checkEquivalence, createTranslator } from '../src/index.js';

const translator = createTranslator();
function checkOutput(source, from, expected) {
  const result = checkEquivalence(translator, { source, from, to: 'sql' });
  assert.ok(result.equivalent, JSON.stringify(result.differences));
  if (translationOnly) {
    return;
  }
  const output = execFileSync(
    'python3',
    [
      '-c',
      `import sqlite3, sys
db = sqlite3.connect(':memory:')
for row in db.execute(sys.stdin.read()):
    print(*row)`,
    ],
    { input: result.translation, encoding: 'utf8' }
  );
  assert.equal(output, expected);
}

describe('SQLite closed loops', () => {
  const lines = `${Array.from({ length: 100 }, (_, index) => {
    const n = index + 1;
    return (
      (n % 3 === 0 ? 'Fizz' : '') + (n % 5 === 0 ? 'Buzz' : '') || String(n)
    );
  }).join('\n')}\n`;
  for (const [file, from, output] of [
    ['hand-written/fizz-buzz.pl', 'perl', lines],
    ['hand-written/fizz-buzz.rb', 'ruby', lines],
    [
      'hand-written/greatest-common-divisor.py',
      'python',
      'The greatest common divisor of 1071 and 462 is 21\n',
    ],
    [
      'hand-written/sum-of-squares.go',
      'go',
      'Sum of squares from 1 to 10:\n385\n',
    ],
    ['independent/repeat-a-string.py', 'python', 'hahahahaha\n***\n'],
  ]) {
    it(`executes and reads back ${file}`, () => {
      const source = readFileSync(
        new URL(`../../examples/programs/${file}`, import.meta.url),
        'utf8'
      );
      checkOutput(source, from, output);
    });
  }

  it('uses the divisor sign with either negative operand', () => {
    checkOutput('print(-8 % 3)\n', 'python', '1\n');
    checkOutput('print(8 % -3)\n', 'python', '-1\n');
  });
  it('follows reordered parameters only through pure forwarders', () => {
    const source = `def copies(n, token):
    return token * n

print(copies(2, "ab"))
print(3 * "z")
`;
    checkOutput(source, 'python', 'abab\nzzz\n');
    assert.throws(() =>
      translator.translate(
        source.replace('return', 'print(token)\n    return'),
        'python',
        'sql'
      )
    );
  });
});
