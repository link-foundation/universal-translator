import assert from 'node:assert/strict';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { javascriptEngine, rustEngine } from '../../scripts/check-rosetta.mjs';

const rust = `fn main() {
    for term in (-4..=7).step_by(3) {
        println!("{}", term);
    }
    for term in (0..8).rev().step_by(2) {
        println!("{}", term);
    }
    for term in (9..=7).rev().step_by(2) {
        println!("{}", term);
    }
    for term in (7..0).step_by(2) {
        println!("{}", term);
    }
    for term in (9007199254740987i64..9007199254740991).step_by(2) {
        println!("{}", term - 9007199254740987);
    }
}
`;
const python = `for term in range(-4, 8, 3):
    print(term)
for term in range(7, -1, -2):
    print(term)
for term in range(7, 8, -2):
    print(term)
for term in range(7, 0, 2):
    print(term)
for term in range(9007199254740987, 9007199254740991, 2):
    print(term - 9007199254740987)
`;
const stdout = '-4\n-1\n2\n5\n7\n5\n3\n1\n0\n2\n';
assert.equal(observeProgram(rust, 'rust', {}).stdout, stdout);
assert.equal(observeProgram(python, 'python', {}).stdout, stdout);
console.log(
  'Native Rust and Python agree on forward, reversed and empty ranges'
);

const [, , translator] = process.argv;
const engines = [
  javascriptEngine(),
  ...(translator ? [rustEngine(translator)] : []),
];
let failures = 0;
for (const engine of engines) {
  for (const [source, from, to] of [
    [rust, 'rust', 'javascript'],
    [python, 'python', 'rust'],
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
