import assert from 'node:assert/strict';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { javascriptEngine, rustEngine } from '../../scripts/check-rosetta.mjs';

const controls = [
  [-4, 3, 7],
  [7, -2, 0],
  [7, -2, 8],
  [7, 2, -1],
  [2147483647, -2147483647, -2147483647],
];
const r = controls
  .map(([start, stride, last]) => {
    const sequence = `base::seq.int(${start}L, ${last}L, by = ${stride}L)`;
    const empty = stride > 0 ? start > last : start < last;
    const range = empty
      ? `if (FALSE) ${sequence} else base::integer()`
      : sequence;
    return `for (term in ${range}) {\n    cat(term, "\\n", sep = "")\n}\n`;
  })
  .join('');
const python = controls
  .map(
    ([start, stride, last]) =>
      `for term in range(${start}, ${last + Math.sign(stride)}, ${stride}):\n    print(term)\n`
  )
  .join('');
const stdout = '-4\n-1\n2\n5\n7\n5\n3\n1\n2147483647\n0\n-2147483647\n';
assert.equal(observeProgram(r, 'r', {}).stdout, stdout);
assert.equal(observeProgram(python, 'python', {}).stdout, stdout);
assert.throws(
  () =>
    observeProgram(
      r.replace('if (FALSE) ', '').replace(' else base::integer()', ''),
      'r',
      {}
    ),
  /wrong sign in 'by' argument/
);
console.log(
  'Native R and Python agree on forward, descending and empty ranges'
);

const binary = process.argv[2];
const engines = [javascriptEngine(), ...(binary ? [rustEngine(binary)] : [])];
let failures = 0;
for (const engine of engines) {
  for (const [source, from, to] of [
    [r, 'r', 'javascript'],
    [python, 'python', 'r'],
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
