import assert from 'node:assert/strict';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { javascriptEngine, rustEngine } from '../../scripts/check-rosetta.mjs';

const [, , rust] = process.argv;
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
const python = `for index in range(-4, 8, 3):
    print(index)
    index = 100
for index in range(7, 0, -2):
    print(index)
for index in range(0, 7, -2):
    print(index)
for index in range(7, 0, 2):
    print(index)
for index in range(9007199254740987, 9007199254740991, 2):
    print(index - 9007199254740987)
`;
const stdout = '-4\n-1\n2\n5\n7\n5\n3\n1\n0\n2\n';
assert.equal(observeProgram(python, 'python', {}).stdout, stdout);

for (const engine of engines) {
  for (const language of ['lua', 'lua@5.1']) {
    const written = engine.translate(python, 'python', language);
    assert.equal(observeProgram(written, language, {}).stdout, stdout);
    engine.assertMeaning(python, written, 'python', language);
    const returned = engine.translate(written, language, 'python');
    assert.equal(observeProgram(returned, 'python', {}).stdout, stdout);
    engine.assertMeaning(written, returned, language, 'python');
    console.log(
      `${engine.name} verifies signed strides, empty ranges and cursor independence in native ${language}`
    );
  }
}
