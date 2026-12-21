import assert from 'node:assert/strict';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { javascriptEngine, rustEngine } from '../../scripts/check-rosetta.mjs';

const julia = `for term in -4:3:7
    println(term)
    term = 100
end
for term in 7:-2:0
    println(term)
end
for term in 0:-2:7
    println(term)
end
for term in 7:2:0
    println(term)
end
for term in 9007199254740987:2:9007199254740990
    println(term - 9007199254740987)
end
`;
const python = `for term in range(-4, 8, 3):
    print(term)
    term = 100
for term in range(7, -1, -2):
    print(term)
for term in range(0, 6, -2):
    print(term)
for term in range(7, 1, 2):
    print(term)
for term in range(9007199254740987, 9007199254740991, 2):
    print(term - 9007199254740987)
`;
const stdout = '-4\n-1\n2\n5\n7\n5\n3\n1\n0\n2\n';
for (const [source, language] of [
  [julia, 'julia'],
  [python, 'python'],
]) {
  assert.equal(observeProgram(source, language, {}).stdout, stdout);
}
console.log('Native Julia and Python agree on signed strides and empty ranges');

const [, , rust] = process.argv;
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
let failures = 0;
for (const engine of engines) {
  for (const [source, from, to] of [
    [julia, 'julia', 'javascript'],
    [python, 'python', 'julia'],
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
