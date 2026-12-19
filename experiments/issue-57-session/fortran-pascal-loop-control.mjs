import assert from 'node:assert/strict';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { javascriptEngine, rustEngine } from '../../scripts/check-rosetta.mjs';

const fortran = `program transfers
  implicit none
  integer :: i, j, retried, cycle, exit
  cycle = 6
  exit = 7
  retried = 0
  do i = 1, 7, 2
    do j = 1, 3
      if (j == 2) cycle
      print '(i0)', j
    end do
    if (i == 1) then
      continue
    else if (i == 3 .and. retried == 0) then
      retried = 1
      cycle
    end if
    if (i == 5) exit
    print '(i0)', i
  end do
  print '(i0)', i
  print '(i0)', cycle
  print '(i0)', exit
end program transfers
`;

const pascal = `program Transfers;
var
  i: Integer;
procedure CoNtInUe;
begin
  writeLn(7);
end;
begin
  for i := 1 to 5 do
  begin
    Continue;
    if i = 2 then System.Continue;
    if i = 4 then System.Break else writeLn(i);
  end;
end.
`;

const [, , rust] = process.argv;
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
const examples = [
  ['fortran', fortran, '1\n3\n1\n1\n3\n1\n3\n5\n6\n7\n'],
  ['pascal', pascal, '7\n1\n7\n7\n3\n7\n'],
];
let failures = 0;
for (const [language, source, expected] of examples) {
  assert.equal(observeProgram(source, language, {}).stdout, expected);
  for (const engine of engines) {
    try {
      const translated = engine.translate(source, language, 'javascript');
      assert.equal(
        observeProgram(translated, 'javascript', {}).stdout,
        expected
      );
      engine.assertMeaning(source, translated, language, 'javascript');
      const restored = engine.translate(translated, 'javascript', language);
      assert.equal(observeProgram(restored, language, {}).stdout, expected);
      engine.assertMeaning(translated, restored, 'javascript', language);
      console.log(`PASS ${engine.name} ${language} loop transfers`);
    } catch (error) {
      console.error(`FAIL ${engine.name} ${language}: ${error.message}`);
      failures += 1;
    }
  }
}
process.exitCode = failures ? 1 : 0;
