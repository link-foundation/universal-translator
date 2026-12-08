import assert from 'node:assert/strict';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { javascriptEngine, rustEngine } from '../../scripts/check-rosetta.mjs';

const ruby = `(-4..7).step(3) do |term|
  puts term
end
(7).step(1, -2) do |term|
  puts term
end
(0).step(7, -2) do |term|
  puts term
end
(7...0).step(2) do |term|
  puts term
end
(9007199254740987...9007199254740991).step(2) do |term|
  puts term - 9007199254740987
end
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
assert.equal(observeProgram(ruby, 'ruby', {}).stdout, stdout);
assert.equal(observeProgram(python, 'python', {}).stdout, stdout);
console.log('Native Ruby and Python agree on signed and empty ranges');

const [, , rust] = process.argv;
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
let failures = 0;
for (const engine of engines) {
  for (const [source, from, to] of [
    [ruby, 'ruby', 'javascript'],
    [python, 'python', 'ruby'],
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
