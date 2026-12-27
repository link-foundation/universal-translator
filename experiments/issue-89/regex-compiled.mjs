// These targets have compilers for this validator but do not yet implement
// the entire general-purpose native runner contract.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { source, stdout, translate } from './regex-validator.mjs';

const cwd = mkdtempSync(join(tmpdir(), 'ut-regex-'));
function run(command, ...args) {
  return execFileSync(command, args, { cwd, encoding: 'utf8' });
}

function compile(target) {
  const program = translate(source, 'typescript', target);
  if (target === 'kova' || target === 'blood') {
    const file = `validator.${target}`;
    writeFileSync(join(cwd, file), program);
    assert.equal(run(target, 'run', file), stdout, target);
  } else if (target === 'crystal') {
    writeFileSync(join(cwd, 'main.cr'), program);
    run('crystal', 'build', 'main.cr', '-o', target);
    assert.equal(run(`./${target}`), stdout, target);
  } else if (target === 'agda') {
    writeFileSync(join(cwd, 'Main.agda'), program);
    const stdlib = process.env.AGDA_STDLIB ?? '/usr/share/agda-stdlib';
    const src = join(stdlib, 'src');
    // Ubuntu ships prebuilt interfaces for a different Agda build. Agda
    // needs to replace them, and the package directory is read-only.
    mkdirSync(join(cwd, 'IO/Primitive'), { recursive: true });
    for (const file of ['IO/Primitive.agda', 'IO/Primitive/Finite.agda']) {
      copyFileSync(join(existsSync(src) ? src : stdlib, file), join(cwd, file));
    }
    run('agda', '-i', '.', '--compile', '--ghc-dont-call-ghc', 'Main.agda');
    run(
      'ghc',
      '-O0',
      '-j1',
      '-o',
      target,
      '-i.',
      '-main-is',
      'MAlonzo.Code.Main',
      'MAlonzo/Code/Main.hs',
      '--make'
    );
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
      compile(target);
    } catch (error) {
      // Agda writes type errors to stdout. Keep the diagnostic without
      // printing the complete dependency build on successful checks.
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
