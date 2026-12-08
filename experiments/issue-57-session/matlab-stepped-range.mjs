import assert from 'node:assert/strict';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { javascriptEngine, rustEngine } from '../../scripts/check-rosetta.mjs';

const controls = [
  [-4, 3, 7],
  [7, -2, 0],
  [7, -2, 8],
  [7, 2, -1],
  [2147483643, 2, 2147483647],
  [-2147483644, -2, -2147483648],
];
const matlab = controls
  .map(
    ([start, stride, last]) =>
      `for term = ${start}:${stride}:${last}\n    fprintf('%d\\n', term);\nend\n`
  )
  .join('');
const python = controls
  .map(
    ([start, stride, last]) =>
      `for term in range(${start}, ${last + Math.sign(stride)}, ${stride}):\n    print(term)\n`
  )
  .join('');
const stdout =
  '-4\n-1\n2\n5\n7\n5\n3\n1\n2147483643\n2147483645\n2147483647\n-2147483644\n-2147483646\n-2147483648\n';
assert.equal(observeProgram(matlab, 'matlab', {}).stdout, stdout);
assert.equal(observeProgram(python, 'python', {}).stdout, stdout);
console.log(
  'Native Octave and Python agree on signed ranges, empty ranges and signed 32-bit endpoints'
);

const binary = process.argv[2];
const engines = [javascriptEngine(), ...(binary ? [rustEngine(binary)] : [])];
let failures = 0;
for (const engine of engines) {
  for (const [source, from, to] of [
    [matlab, 'matlab', 'javascript'],
    [python, 'python', 'matlab'],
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
