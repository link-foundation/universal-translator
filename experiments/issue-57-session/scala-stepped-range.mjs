import assert from 'node:assert/strict';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { javascriptEngine, rustEngine } from '../../scripts/check-rosetta.mjs';

const scala = `object Main {
  def main(arguments: Array[String]): Unit = {
    for (term <- -4 to 7 by 3) { println(term) }
    for (term <- 7 until 0 by -2) { println(term) }
    for (term <- 0 to 7 by -2) { println(term) }
    for (term <- 7 until 0 by 2) { println(term) }
    for (term <- 9007199254740987L to 9007199254740990L by 2L) {
      println(term - 9007199254740987L)
    }
  }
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
const editions = ['scala', 'scala@2.9'];
for (const edition of editions) {
  assert.equal(observeProgram(scala, edition, {}).stdout, stdout);
}
assert.equal(observeProgram(python, 'python', {}).stdout, stdout);
console.log(
  'Native Scala 3, Scala 2.9 and Python agree on signed and empty ranges'
);

const [, , rust] = process.argv;
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
let failures = 0;
for (const engine of engines) {
  for (const edition of editions) {
    for (const [source, from, to] of [
      [scala, edition, 'javascript'],
      [python, 'python', edition],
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
}
process.exitCode = failures > 0 ? 1 : 0;
