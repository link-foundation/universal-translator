import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { it } from 'test-anywhere';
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
    if (process.platform !== 'win32') {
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
  if (process.platform !== 'win32') {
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
