import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  checkedTranslation,
  javascriptEngine,
  rustEngine,
} from '../../scripts/check-rosetta.mjs';

const [, , rust] = process.argv;
const python = `word = "a😀é"
print(word[1:3])
print(word[-2:])
print(word[:-1])
print(word[:])
print(word[-60:90:1])
print(word[3:1])
print(word[-3])
print("x😀y"[1:-1])
print("🍎"[0])
`;
const runs = [{ stdout: '😀e\né\na😀e\na😀é\na😀é\n\n😀\n😀\n🍎\n' }];
assertBehavior(observeProgram, python, 'python', runs);
for (const engine of [
  javascriptEngine(),
  ...(rust ? [rustEngine(rust)] : []),
]) {
  for (const target of ['javascript', 'rust', 'go', 'cpp', 'c', 'python']) {
    const written = checkedTranslation(engine, python, 'python', target);
    assertBehavior(observeProgram, written, target, runs);
    console.log(`${engine.name} preserved Python text bounds in ${target}`);
  }
}

// A bound that can change sign at runtime has to select the normalized
// position at the point where it is used.
const dynamic = `def section(word: str, left: int, right: int) -> str:
    return word[left:right]

print(section("a😀é", 1, -1))
print(section("a😀é", -2, 4))
print(section("a😀é", -9, 20))
print(section("a😀é", 3, 0))
`;
const namedBounds = [{ stdout: '😀e\né\na😀é\n\n' }];
assertBehavior(observeProgram, dynamic, 'python', namedBounds);
for (const engine of [
  javascriptEngine(),
  ...(rust ? [rustEngine(rust)] : []),
]) {
  for (const target of ['javascript', 'rust', 'go', 'cpp', 'c', 'python']) {
    const written = checkedTranslation(engine, dynamic, 'python', target);
    assertBehavior(observeProgram, written, target, namedBounds);
    console.log(`${engine.name} preserved named Python bounds in ${target}`);
  }
}
