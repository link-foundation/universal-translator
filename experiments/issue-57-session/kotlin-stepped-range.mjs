import assert from 'node:assert/strict';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { javascriptEngine, rustEngine } from '../../scripts/check-rosetta.mjs';

const kotlin = `fun main() {
    for (term in -4..7 step 3) {
        println(term)
    }
    for (term in 7 downTo 0 step 2) {
        println(term)
    }
    for (term in 0 downTo 7 step 2) {
        println(term)
    }
    for (term in 7 until 0 step 2) {
        println(term)
    }
    for (term in 2147483645..2147483647 step 2) {
        println(term - 2147483645)
    }
    for (term in -2147483646 downTo -2147483648 step 2) {
        println(term + 2147483646)
    }
    for (term in -2147483648 until -2147483648 step 2) {
        println(term)
    }
    for (term in 2 downTo 1) {
        println(term)
    }
}
`;
const python = `for term in range(-4, 8, 3):
    print(term)
for term in range(7, -1, -2):
    print(term)
for term in range(0, 6, -2):
    print(term)
for term in range(7, 0, 2):
    print(term)
for term in range(2147483645, 2147483648, 2):
    print(term - 2147483645)
for term in range(-2147483646, -2147483649, -2):
    print(term + 2147483646)
for term in range(-2147483648, -2147483648, 2):
    print(term)
for term in range(2, 0, -1):
    print(term)
`;
const stdout = '-4\n-1\n2\n5\n7\n5\n3\n1\n0\n2\n0\n-2\n2\n1\n';
for (const [source, language] of [
  [kotlin, 'kotlin'],
  [python, 'python'],
]) {
  assert.equal(observeProgram(source, language, {}).stdout, stdout);
}
console.log(
  'Native Kotlin and Python agree on strides, empty ranges and Int bounds'
);

const [, , rust] = process.argv;
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
let failures = 0;
for (const engine of engines) {
  for (const [source, from, to] of [
    [kotlin, 'kotlin', 'javascript'],
    [python, 'python', 'kotlin'],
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
