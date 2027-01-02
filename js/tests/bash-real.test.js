import { translationOnly } from './translation-only.js';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { it } from 'test-anywhere';
import runtime from '../../data/runtime/runtime-operations.json' with { type: 'json' };
import { createTranslator } from '../src/index.js';
import { meaningDifference } from '../src/meta/tree.js';
import {
  operatorProbes,
  probeProgram,
} from '../../scripts/parity/operators.mjs';

const translator = createTranslator();

function checkProgram(program) {
  const written = translator.fromMeta(program, 'bash');
  const back = translator.toMeta(written, 'bash');
  assert.equal(meaningDifference(program, back), undefined, written);
  assert.equal(
    back.main.statements.at(-1).value?.type,
    program.main.statements.at(-1).value?.type
  );
  return written;
}

function run(source) {
  const result = spawnSync('bash', ['--noprofile', '--norc', '-eu'], {
    input: source,
    encoding: 'utf8',
    timeout: 3000,
    env: { PATH: '/usr/bin:/bin' },
  });
  if (result.error) {
    throw result.error;
  }
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  return result.stdout;
}

it('copies every value when a Bash function returns a numeric array', () => {
  const program = translator.toMeta(
    `function sumDifference(left, right) {
  return [left + right, left - right];
}
const [total, delta] = sumDifference(9, 3);
const [secondTotal, secondDelta] = sumDifference(-1, 6);
console.log(total);
console.log(delta);
console.log(secondTotal);
console.log(secondDelta);
`,
    'javascript'
  );
  const written = checkProgram(program);
  if (!translationOnly) {
    assert.equal(run(written), '12\n6\n5\n-7\n');
  }
});

it('keeps integer and real arrays from separate Bash calls', () => {
  const source = readFileSync(
    new URL(
      '../../examples/programs/collections/numeric-array-results.js',
      import.meta.url
    ),
    'utf8'
  );
  const written = checkProgram(translator.toMeta(source, 'javascript'));
  if (!translationOnly) {
    assert.equal(run(written), '4\n0.25\n');
  }
});

const operations = {
  remainder: (a, b) => a % b,
  power: (a, b) => a ** b,
  negate: (a) => -a,
  equal: (a, b) => a === b,
  notEqual: (a, b) => a !== b,
  less: (a, b) => a < b,
  lessOrEqual: (a, b) => a <= b,
  greater: (a, b) => a > b,
  greaterOrEqual: (a, b) => a >= b,
};

it('round trips Bash real operators and runs each numeric signature', () => {
  for (const probe of operatorProbes()) {
    if (
      !probe.operands.includes('real') ||
      !Object.hasOwn(operations, probe.operator)
    ) {
      continue;
    }
    const program = probeProgram(probe);
    const [base, print] = program.main.statements;
    const expected = Number(
      operations[probe.operator](base.value.value, print.value.right?.value)
    );
    const written = checkProgram(program);
    if (!translationOnly && process.platform !== 'win32') {
      const stdout = run(written);
      assert.match(stdout, /^-?\d+(?:\.\d+)?\n$/u);
      assert.ok(
        Math.abs(Number(stdout) - expected) <=
          Number.EPSILON * Math.max(1, Math.abs(expected)),
        written
      );
    }
  }
});

it('preserves signed remainder, nested calls and real branch tests in Bash', () => {
  const program = translator.toMeta(
    'const x = -7.5; console.log(x % 2); console.log(-x); if ((x + 1) > (x - 1)) { console.log(1); } else { console.log(0); }',
    'javascript'
  );
  const written = checkProgram(program);
  assert.throws(() =>
    translator.toMeta(written.replace('lhs % rhs', 'lhs + rhs'), 'bash')
  );
  if (!translationOnly && process.platform !== 'win32') {
    assert.equal(run(written), '-1.5\n7.5\n1\n');
  }
});

it('rejects unsafe real divisors and unlifted Bash elif comparisons', () => {
  for (const statement of [
    'console.log(x % 0);',
    'console.log(x % x);',
    'if (x > 2) { console.log(1); } else if (x > 1) { console.log(2); }',
  ]) {
    assert.throws(
      () =>
        translator.translate(
          `const x = 7.5; ${statement}`,
          'javascript',
          'bash'
        ),
      /does not support real-number/u
    );
  }
});

it('preserves named integer powers with either sign and rejects unsafe results', () => {
  const source = (factor, degree) =>
    `const factor = ${factor}; const degree = ${degree}; console.log(factor ** degree);`;
  for (const [base, exponent, expected] of [
    [0, 0, '1'],
    [0, 3, '0'],
    [2, 3, '8'],
    [2, -3, '0.125'],
    [-2, -3, '-0.125'],
  ]) {
    const program = translator.toMeta(source(base, exponent), 'javascript');
    const written = checkProgram(program);
    const result = translator
      .toMeta(written, 'bash')
      .main.statements.at(-1).value;
    assert.deepEqual(
      [result.operator, result.left.type, result.right.type, result.type],
      ['power', 'integer', 'integer', 'real']
    );
    if (!translationOnly && process.platform !== 'win32') {
      assert.equal(run(written), `${expected}\n`);
    }
  }
  for (const [base, degree] of [
    [0, -1],
    [2, 54],
    [2, -2000],
  ]) {
    assert.throws(
      () => translator.translate(source(base, degree), 'javascript', 'bash'),
      /does not support real-number/u
    );
  }
  const literal = translator.translate(
    'console.log(2 ** 3);',
    'javascript',
    'bash'
  );
  assert.match(literal, /2 \*\* 3/u);
  const reciprocal = checkProgram(
    translator.toMeta('console.log(2 ** -3);', 'javascript')
  );
  if (!translationOnly && process.platform !== 'win32') {
    assert.equal(run(reciprocal), '0.125\n');
  }
});

it('keeps a single integer expansion as text for Bash scalar operations', () => {
  const source = [
    'const n = 42;',
    'if ("42" === `${n}`) {',
    '    console.log(`${n}`.length);',
    '}',
  ].join('\n');
  const bash = checkProgram(translator.toMeta(source, 'javascript'));
  if (!translationOnly) {
    assert.equal(run(bash), '2\n');
  }
  const js = translator.translate(bash, 'bash', 'javascript');
  assert.match(js, /ut_scalar_compare\("42", `\$\{n\}`\)/u);
});

it('keeps text calls inside short-circuited Bash loop tests', () => {
  const program = translator.toMeta(
    `function keep(value) { return value; }
let i = 0;
while (i < 2 && keep("two words\\n") !== keep("two words")) {
  i = i + 1;
}
console.log(i);
`,
    'javascript'
  );
  const written = checkProgram(program);
  assert.match(written, /} && {/);
  assert.ok(!written.includes('$(ut_scalar_compare'), written);
  if (!translationOnly) {
    assert.equal(run(written), '2\n');
  }
});

it('evaluates text commands in the selected Bash elif test', () => {
  const task = JSON.parse(
    readFileSync(new URL('../../examples/rosetta/401.json', import.meta.url))
  );
  // Exercise the first branch, the elif and neither without spawning a
  // command for every letter of the full native conformance case.
  const source = task.source.slice(0, task.source.indexOf('console.log('));
  const bash = checkProgram(
    translator.toMeta(`${source}console.log(cases("aA!"));`, 'javascript')
  );
  assert.match(bash, /elif \{/u);
  if (!translationOnly) {
    assert.equal(run(bash), 'AA!\naa!\nAa!\n');
  }
});

it('passes each Bash text array as a count and separately quoted words', () => {
  const program = translator.toMeta(
    `function pair(i, a, b, j) {
      return a[i] + b[j];
    }
    const labels = ["a b", "*", ""];
    console.log(pair(0, labels, ["end", " * "], 1));
    console.log(pair(2, labels, ["$PATH", "other"], 0));`,
    'javascript'
  );
  const written = checkProgram(program);
  if (!translationOnly) {
    assert.equal(run(written), 'a b * \n$PATH\n');
  }
  assert.throws(() =>
    translator.toMeta(written.replace('shift', 'echo'), 'bash')
  );
  assert.throws(() =>
    translator.toMeta(written.replace("2 'end'", "99 'end'"), 'bash')
  );
});

it('restores saved call results inside a Bash array literal', () => {
  const source = `inc() {
    local n=$1
    REPLY=$((n + 1)); return
}
inc 1
REPLY_1="$REPLY"
inc 2
REPLY_2="$REPLY"
numbers=("$REPLY_1" "$REPLY_2")
echo "\${numbers[0]}"
echo "\${numbers[1]}"
`;
  const js = translator.translate(source, 'bash', 'javascript');
  assert.ok(js.includes('const numbers = [inc(1), inc(2)];'), js);
  assert.doesNotMatch(js, /REPLY/u);
});

it('compares UTF-8 text and encoded NUL in the calling Bash process', () => {
  const source = `let i = 0;
while (i < 3 && "é" < "🌱" && "a\\nz" < "aa") {
  i = i + 1;
}
console.log(i);
`;
  const bash = checkProgram(translator.toMeta(source, 'javascript'));
  assert.ok(bash.includes('ut_scalar_compare '), bash);
  assert.ok(!bash.includes('$(ut_scalar_compare'), bash);
  if (!translationOnly) {
    // File reads represent NUL with an invalid UTF-8 byte. Bash cannot
    // carry an actual NUL in a variable or a command-line argument.
    const encoded = `\nut_scalar_compare $'a\\xffz' 'aa'\necho "$REPLY"\n`;
    assert.equal(run(bash + encoded), '3\n-1\n');
  }
});

it('short-circuits indexed Bash text equality without a comparison call', () => {
  const source = `const words = ["*", "two words", "", "é"];
let i = 0;
while (i < words.length && words[i] !== "x") {
  i++;
}
while (i > 0 && words[i - 1] === "é") {
  i--;
}
console.log(i);
`;
  const bash = checkProgram(translator.toMeta(source, 'javascript'));
  assert.match(bash, /builtin test "\$\{words\[i\]\}" != 'x'/u);
  assert.match(bash, /builtin test .+ = 'é'/u);
  if (!translationOnly) {
    assert.equal(run(bash), '3\n');
  }
  for (const change of ["!='x'", '!= x', "< 'x'", "!= 'x' 'extra'"]) {
    assert.throws(() =>
      translator.toMeta(bash.replace("!= 'x'", change), 'bash')
    );
  }
});

it('recognizes the previous Bash comparison helper only when intact', () => {
  const body = runtime['bash-legacy'].TextCompare.replaceAll(
    '@NAME@',
    'ut_scalar_compare'
  );
  const source = `# Universal Translator Unicode scalar operation: ut_scalar_compare
${body}
a='a'
b='b'
echo $(( $(ut_scalar_compare "$a" "$b") < 0 ))
`;
  const js = translator.translate(source, 'bash', 'javascript');
  assert.ok(js.includes('ut_scalar_compare(a, b) < 0'), js);
  assert.throws(() =>
    translator.toMeta(source.replace("printf '%s' -1", "printf '%s' 1"), 'bash')
  );
});

it('checks the value of a named real array initializer before accepting it', () => {
  const source = (binding) => `${binding}
const measurements = [start, 1.25];
console.log(measurements[0]);`;
  const written = checkProgram(
    translator.toMeta(source('const start = 2;'), 'javascript')
  );
  assert.ok(written.includes('measurements=("$start" 1.25)'));
  if (!translationOnly) {
    assert.equal(run(written), '2\n');
  }
  for (const binding of [
    'const start = 1025;',
    'const start = 0.1;',
    'let start = 2; start = 1025;',
  ]) {
    assert.throws(
      () => translator.translate(source(binding), 'javascript', 'bash'),
      /real-number/u
    );
  }
});

it('prints whole Bash reals without a point and preserves their type', () => {
  const source = [3.75, '-40.0', '100.0', '0.0', '-0.0']
    .map((n) => `console.log(${n});`)
    .join('\n');
  const program = translator.toMeta(source, 'javascript');
  const written = checkProgram(program);
  const back = translator.toMeta(written, 'bash');
  assert.ok(back.main.statements.every(({ value }) => value.type === 'real'));
  if (!translationOnly) {
    assert.equal(run(written), '3.75\n-40\n100\n0\n-0\n');
  }
  for (const argument of [
    '',
    '- 3.0',
    '3.5',
    '1.0 2.0',
    '"$x"',
    '1.00000000000000001',
    '9007199254740992.0',
  ]) {
    assert.throws(() => translator.toMeta(`printf '%.0f' ${argument}`, 'bash'));
  }
});

it('evaluates Bash expression fragments without executing their value as a command', () => {
  const snippets = [
    'probe',
    '"not a command"',
    '"--"',
    '42',
    'true',
    '2 + 3',
    '1.25',
    '[1, 2]',
    '[1.0, 2.5]',
    '`prefix ${probe}!`',
    '1.25 + 2.75',
  ];
  for (const input of snippets) {
    const code = translator.translateFragment(input, 'javascript', 'bash');
    assert.match(code, /builtin : /u);
    assert.equal(
      translator.translateFragment(code, 'bash', 'javascript'),
      translator.translateFragment(input, 'javascript', 'javascript'),
      code
    );
    if (!translationOnly && process.platform !== 'win32') {
      const output = run(
        `probe() { echo called; }\nprobe="not a command"\n${code}`
      );
      assert.equal(output, '', code);
    }
  }
});

it('rejects ambiguous colon arguments or a shadowed Bash builtin', () => {
  for (const input of [
    'builtin : (1 2)',
    'builtin : 1 2',
    'builtin() { echo 1; }\nbuiltin : 2',
  ]) {
    assert.throws(() => translator.toMeta(input, 'bash'));
  }
});

it('keeps text returned by Bash real formatters literal', () => {
  const source = `function label(data) {
  const x = data[0];
  let text = "nonnegative";
  if (x < 0.0) {
    text = "-n";
  }
  return text;
}
const result = label([-1.5, 2.25]);
console.log(result);
console.log(label([2.25]));
`;
  const written = checkProgram(translator.toMeta(source, 'javascript'));
  if (!translationOnly) {
    assert.equal(run(written), '-n\nnonnegative\n');
  }
  for (const extra of ['console.log(x);', 'const ratio = x / x;']) {
    assert.throws(
      () =>
        translator.translate(
          source.replace('return text;', `${extra} return text;`),
          'javascript',
          'bash'
        ),
      /does not support real-number/u
    );
  }
});

it('rechecks bounded real scaling loops in Bash', () => {
  const source = `let rest = 125.0;
let exponent = 0;
while (rest >= 10.0) {
  rest = rest / 10.0;
  exponent++;
}
console.log(rest);
console.log(exponent);
`;
  const written = checkProgram(translator.toMeta(source, 'javascript'));
  const halved = checkProgram(
    translator.toMeta(
      'let x = 8.0; while (x > 1.0) { x = x / 2.0; } console.log(x);',
      'javascript'
    )
  );
  if (!translationOnly) {
    assert.equal(run(halved), '1\n');
    assert.equal(run(written), '1.25\n2\n');
  }
  for (const invalid of [
    source.replace('/ 10.0', '/ 1.0'),
    source.replace('>= 10.0', '>= 0.0'),
    source.replace('125.0', '100.0 + 25.0'),
    source.replace('exponent++;', 'rest = 125.0;'),
  ]) {
    assert.throws(
      () => translator.translate(invalid, 'javascript', 'bash'),
      /does not support real-number/u
    );
  }
});

it('checks the next real product before scaling up in Bash', () => {
  const source = `const limit = 1000.0;
let place = 1.0;
while (limit >= place * 10.0) {
  place *= 10.0;
}
console.log(place);
`;
  const written = checkProgram(translator.toMeta(source, 'javascript'));
  const both = checkProgram(
    translator.toMeta(
      source.replace(
        'console.log(place);',
        'while (place >= 10.0) { place = place / 10.0; } console.log(place);'
      ),
      'javascript'
    )
  );
  const strict = checkProgram(
    translator.toMeta(source.replace('limit >=', '1000.0 >'), 'javascript')
  );
  if (!translationOnly) {
    assert.equal(run(written), '1000\n');
    assert.equal(run(strict), '100\n');
    assert.equal(run(both), '1\n');
  }
  for (const invalid of [
    source.replace('1.0;', '0.0;'),
    source.replaceAll('10.0', '1.0'),
    source.replace('*= 10.0', '*= 2.0'),
    source.replace('1000.0', '500.0 + 500.0'),
    source.replace('1000.0', '1000000000000000.0'),
    source.replace('place *= 10.0;', 'place *= 10.0; place = 1.0;'),
  ]) {
    assert.throws(
      () => translator.translate(invalid, 'javascript', 'bash'),
      /does not support real-number/u
    );
  }
});

it('extracts digits with bounded repeated subtraction in Bash', () => {
  const source = `let text = "";
let rest = 905.0;
let place = 10.0;
while (rest >= place * 10.0) {
  place *= 10.0;
}
while (place >= 1.0) {
  let digit = 0;
  while (rest >= place) {
    digit++;
    rest -= place;
  }
  text = \`\${text}\${digit}\`;
  if (place === 10.0) {
    text += ".";
  }
  place = place / 10.0;
}
console.log(text);
`;
  const written = checkProgram(translator.toMeta(source, 'javascript'));
  const plain = source
    .replace('905.0', '35.5')
    .replace('while (rest >= place * 10.0) {\n  place *= 10.0;\n}\n', '')
    .replace('  if (place === 10.0) {\n    text += ".";\n  }\n', '');
  const truncated = checkProgram(translator.toMeta(plain, 'javascript'));
  if (!translationOnly) {
    assert.equal(run(written), '90.5\n');
    assert.equal(run(truncated), '35\n');
  }
  for (const invalid of [
    source.replace('905.0', '1025.0'),
    plain.replace('35.5', '35.1'),
    source.replace('rest -= place;', 'rest += place;'),
    source.replace('rest -= place;', 'rest -= place; place = 0.0;'),
    source.replace('place >= 1.0', 'place >= 0.0'),
    source.replace('text += ".";', 'rest = 905.0;'),
  ]) {
    assert.throws(
      () => translator.translate(invalid, 'javascript', 'bash'),
      /does not support real-number/u
    );
  }
});

it('packs computed Bash vector elements after lifting real operations in order', () => {
  const source = `function storage(n) {
  return new Array(n).fill(0.0);
}
function ratio(x, scale) {
  return x / scale;
}
function signs(data) {
  let out = "";
  for (let i = 0; i < data.length; i++) {
    if (data[i] < 0.0) {
      out += "-";
    } else {
      out += "+";
    }
  }
  return out;
}
const values = storage(3);
values[1] = -2.5;
const scale = 0.5;
console.log(signs([ratio(values[1], scale), ratio(1.25, scale), values[1 + 0], 1e-8]));
console.log(signs([1e-8, -0.1]));
`;
  const written = checkProgram(translator.toMeta(source, 'javascript'));
  assert.ok(written.includes('signs "$REPLY_1 $REPLY '), written);
  assert.throws(() =>
    translator.toMeta(
      written.replace('$REPLY_1 $REPLY', '$REPLY_1$REPLY'),
      'bash'
    )
  );
  assert.throws(
    () =>
      translator.translate(
        source.replace('x / scale', 'x / 0.0'),
        'javascript',
        'bash'
      ),
    /real-number/u
  );
  if (!translationOnly) {
    assert.equal(run(written), '-+-+\n+-\n');
    assert.throws(() => run(written.replace('scale=0.5', 'scale=0.0')));
  }
});
