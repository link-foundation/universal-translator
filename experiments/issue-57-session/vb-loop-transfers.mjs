import assert from 'node:assert/strict';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { javascriptEngine, rustEngine } from '../../scripts/check-rosetta.mjs';

const source = `Module Program
    Sub Main()
        For outer As Long = 1 To 4
            Dim inner As Long = 0
            While inner < 4
                inner += 1
                If inner = 2 Then
                    continue while
                ElseIf inner = 4 Then
                    exit while
                End If
                Console.WriteLine(inner)
            End While
            If outer = 1 Then
                Continue For
            ElseIf outer = 3 Then
                Exit For
            End If
            Console.WriteLine(outer)
        Next
    End Sub
End Module
`;

const expected = '1\n3\n1\n3\n2\n1\n3\n';
assert.equal(observeProgram(source, 'vb', {}).stdout, expected);
const cases = [
  ['continue while', 'Continue For'],
  ['exit while', 'Exit For'],
  ['continue while', 'Continue Do'],
];
const [, , rust] = process.argv;
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
let failures = 0;
for (const engine of engines) {
  try {
    const translated = engine.translate(source, 'vb', 'javascript');
    assert.equal(observeProgram(translated, 'javascript', {}).stdout, expected);
    engine.assertMeaning(source, translated, 'vb', 'javascript');
    const restored = engine.translate(translated, 'javascript', 'vb');
    assert.equal(observeProgram(restored, 'vb', {}).stdout, expected);
    engine.assertMeaning(translated, restored, 'javascript', 'vb');
    for (const [original, replacement] of cases) {
      assert.throws(
        () =>
          engine.translate(
            source.replace(original, replacement),
            'vb',
            'javascript'
          ),
        /loop transfer requires the innermost For or While/
      );
    }
    console.log(`PASS ${engine.name} Visual Basic loop transfers`);
  } catch (error) {
    console.error(
      `FAIL ${engine.name} Visual Basic loop transfers: ${error.message}`
    );
    failures += 1;
  }
}
process.exitCode = failures ? 1 : 0;
