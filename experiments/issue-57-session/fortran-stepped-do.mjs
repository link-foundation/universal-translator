import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { javascriptEngine, rustEngine } from '../../scripts/check-rosetta.mjs';

const source = `program progression
  implicit none
  integer :: term
  term = 100
  do term = -4, 7, 3
    print '(i0)', term
  end do
  print '(i0)', term
  do term = 7, 0, -2
    print '(i0)', term
  end do
  print '(i0)', term
  do term = 0, 7, -2
    print '(i0)', term
  end do
  print '(i0)', term
  do term = 7, 0, 2
    print '(i0)', term
  end do
  print '(i0)', term
end program progression
`;
const stdout = '-4\n-1\n2\n5\n8\n7\n5\n3\n1\n-1\n0\n7\n';
const workdir = mkdtempSync(join(tmpdir(), 'fortran-stepped-do-'));
try {
  const file = join(workdir, 'progression.f90');
  const executable = join(workdir, 'progression');
  writeFileSync(file, source);
  execFileSync('gfortran', [
    '-std=f2018',
    '-Wall',
    '-Werror',
    '-Wno-zerotrip',
    '-o',
    executable,
    file,
  ]);
  assert.equal(execFileSync(executable, { encoding: 'utf8' }), stdout);
} finally {
  rmSync(workdir, { recursive: true, force: true });
}
console.log(
  'Native Fortran preserves the terminal value and empty-range initialization'
);

const [, , rust] = process.argv;
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
let failures = 0;
for (const engine of engines) {
  try {
    for (const language of ['javascript', 'python']) {
      const written = engine.translate(source, 'fortran', language);
      assert.equal(observeProgram(written, language, {}).stdout, stdout);
      engine.assertMeaning(source, written, 'fortran', language);
      console.log(
        `${engine.name} verifies native ${language} and recursive read-back`
      );
    }
  } catch (error) {
    console.error(`${engine.name}: ${error.message}`);
    failures += 1;
  }
}
process.exitCode = failures > 0 ? 1 : 0;
