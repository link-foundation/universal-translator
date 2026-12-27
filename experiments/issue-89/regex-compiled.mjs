// These targets have compilers for this validator but do not yet implement
// the entire general-purpose native runner contract.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { source, stdout, translate } from './regex-validator.mjs';

const cwd = mkdtempSync(join(tmpdir(), 'ut-regex-'));
function run(command, ...args) {
  return execFileSync(command, args, { cwd, encoding: 'utf8' });
}

function compile(target) {
  const program = translate(source, 'typescript', target);
  if (target === 'crystal') {
    writeFileSync(join(cwd, 'main.cr'), program);
    run('crystal', 'build', 'main.cr', '-o', target);
  } else {
    writeFileSync(join(cwd, 'Main.agda'), program);
    const stdlib = process.env.AGDA_STDLIB ?? '/usr/share/agda-stdlib';
    const src = join(stdlib, 'src');
    run(
      'agda',
      '-i',
      existsSync(src) ? src : stdlib,
      '-i',
      '.',
      '--compile',
      '--ghc-dont-call-ghc',
      'Main.agda'
    );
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
  }
  assert.equal(run(`./${target}`), stdout, target);
  console.log('ok', target);
}

try {
  for (const target of ['agda', 'crystal']) {
    try {
      compile(target);
    } catch (error) {
      console.error(target, error.message);
      process.exitCode = 1;
    }
  }
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
