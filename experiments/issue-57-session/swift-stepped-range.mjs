import assert from 'node:assert/strict';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { javascriptEngine, rustEngine } from '../../scripts/check-rosetta.mjs';

const swift = `for term in Swift.stride(from: -4, through: 7, by: 3) {
    print(term)
}
for term in Swift.stride(from: 7, to: 0, by: -2) {
    print(term)
}
for term in Swift.stride(from: 0, through: 7, by: -2) {
    print(term)
}
for term in Swift.stride(from: 7, to: 0, by: 2) {
    print(term)
}
for term in Swift.stride(from: 9007199254740987, through: 9007199254740990, by: 2) {
    print(term - 9007199254740987)
}
`;
const python = `for term in range(-4, 8, 3):
    print(term)
for term in range(7, 0, -2):
    print(term)
for term in range(0, 6, -2):
    print(term)
for term in range(7, 0, 2):
    print(term)
for term in range(9007199254740987, 9007199254740991, 2):
    print(term - 9007199254740987)
`;
const stdout = '-4\n-1\n2\n5\n7\n5\n3\n1\n0\n2\n';
assert.equal(observeProgram(swift, 'swift', {}).stdout, stdout);
assert.equal(observeProgram(python, 'python', {}).stdout, stdout);
console.log('Native Swift and Python agree on signed and empty ranges');

const [, , rust] = process.argv;
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
let failures = 0;
for (const engine of engines) {
  for (const [source, from, to] of [
    [swift, 'swift', 'javascript'],
    [python, 'python', 'swift'],
  ]) {
    try {
      const written = engine.translate(source, from, to);
      assert.equal(observeProgram(written, to, {}).stdout, stdout);
      engine.assertMeaning(source, written, from, to);
      console.log(
        `${engine.name} verifies ${from} to ${to} output and recursive read-back`
      );
    } catch (error) {
      console.error(`${engine.name} ${from} to ${to}: ${error.message}`);
      failures += 1;
    }
  }
}
process.exitCode = failures > 0 ? 1 : 0;
