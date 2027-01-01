import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTranslator } from '../../js/src/index.js';
import {
  exampleParts,
  writeExamplePart,
} from '../../examples/universal-app/src/examples.js';
const t = createTranslator();
const source = readFileSync(
  'examples/programs/palindrome-detection.js',
  'utf8'
);
const meta = t.toMeta(source, 'javascript');
const part = exampleParts(meta, 'Statement').find(
  (s) => s.kind === 'CountingLoop'
);
const loop = writeExamplePart(t, meta, 'Statement', part);
const predicate = 'if (x < 2) { return x; } return 3;';
const palindrome = `${loop}\nreturn "yes";`;
for (const input of [loop, predicate, palindrome]) {
  for (const to of ['fortran', 'matlab']) {
    const text = t.translateFragment(input, 'javascript', to);
    assert.equal(
      t.translateFragment(text, to, 'javascript'),
      t.translateFragment(input, 'javascript', 'javascript')
    );
  }
}
console.log('Fortran and MATLAB passed all six readbacks');
const directory = mkdtempSync(join(tmpdir(), 'ut-return-'));
const binary = join(directory, 'verify');
try {
  const input = `function palindrome(input,size) result(ut_fragment_result)
implicit none
character(len=*),intent(in)::input
integer(8),intent(in)::size
character(len=3)::ut_fragment_result
${t.translateFragment(palindrome, 'javascript', 'fortran')}
end function palindrome
program main
implicit none
character(len=3),external :: palindrome
print *, f(1_8), f(8_8)
print *, palindrome('abba',4_8), palindrome('abca',4_8)
contains
integer(8) function f(x) result(ut_fragment_result)
integer(8),intent(in) :: x
${t.translateFragment(predicate, 'javascript', 'fortran')}
end function f
end program main
`;
  execFileSync('gfortran', ['-std=f2018', '-x', 'f95', '-o', binary, '-'], {
    input,
  });
  const result = execFileSync(binary, { encoding: 'utf8' })
    .trim()
    .replace(/\s+/gu, ' ');
  assert.equal(result, '1 3 yesno');
  console.log('Fortran branches and Unicode helper calls passed', result);
} finally {
  rmSync(directory, { recursive: true, force: true });
}
