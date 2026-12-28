import { compileRattle } from '../../examples/programs/rattle-source.mjs';
// These targets have compilers for this validator but do not yet implement
// the entire general-purpose native runner contract.
import { compileAgda } from '../../examples/programs/agda-source.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { stdout, validatorPrograms } from './regex-validator.mjs';

const cwd = mkdtempSync(join(tmpdir(), 'ut-regex-'));
function run(command, ...args) {
  return execFileSync(command, args, { cwd, encoding: 'utf8' });
}

function compile(target, program) {
  if (target === 'kova' || target === 'blood') {
    const file = `validator.${target}`;
    writeFileSync(join(cwd, file), program);
    assert.equal(run(target, 'run', file), stdout, target);
  } else if (target === 'rattle') {
    const [tool, args] = compileRattle(cwd, program);
    assert.equal(run(tool, ...args), stdout, target);
  } else if (target === 'crystal') {
    writeFileSync(join(cwd, 'main.cr'), program);
    run('crystal', 'build', 'main.cr', '-o', target);
    assert.equal(run(`./${target}`), stdout, target);
  } else if (target === 'agda') {
    compileAgda(cwd, program);
    assert.equal(run(`./${target}`), stdout, target);
  } else {
    throw new Error(`Unknown compiler: ${target}`);
  }
  console.log('ok', process.env.UT_RUST ? 'Rust' : 'JavaScript', target);
}

try {
  const targets = process.argv.slice(2);
  for (const target of targets.length ? targets : ['agda', 'crystal']) {
    try {
      for (const program of validatorPrograms(target)) {
        compile(target, program);
      }
    } catch (error) {
      console.error(
        target,
        error.message,
        error.stdout?.toString().slice(-4000) ?? ''
      );
      process.exitCode = 1;
    }
  }
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
