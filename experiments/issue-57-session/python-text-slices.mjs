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
