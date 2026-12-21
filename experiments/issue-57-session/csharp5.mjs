import assert from 'node:assert/strict';
import { observeProgram } from '../../examples/programs/verify-native.mjs';

const source = `class Program {
    static void Main(string[] args) {
        System.Console.WriteLine(args[0] + System.Console.ReadLine());
    }
}`;
assert.equal(
  observeProgram(source, 'csharp@5', { args: ['Hello '], input: 'world!\n' })
    .stdout,
  'Hello world!\n'
);

const interpolated = source.replace(
  'args[0] + System.Console.ReadLine()',
  '$"{args[0]}{System.Console.ReadLine()}"'
);
assert.throws(
  () => observeProgram(interpolated, 'csharp@5', {}),
  /interpolated strings.*C# 5/
);
console.log('C# 5 accepts the fixture and rejects C# 6 string interpolation.');
