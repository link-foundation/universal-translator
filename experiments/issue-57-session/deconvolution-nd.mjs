// Pass the raw numerical data from the pinned revision in the case study.
// The only executable inputs are the four locally authored programs.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { functionFixture } from '../../examples/rosetta/priority/functions.mjs';
import { tensorDeconvolution } from '../../examples/rosetta/priority/deconvolution-nd.mjs';
import { rows } from '../../examples/rosetta/priority/matrix-output.mjs';

const data = await readFile(process.argv[2]);
assert.equal(
  createHash('sha256').update(data).digest('hex'),
  '72db6a9e460660c8b23c130d9f889e5f2b370cd2538f2dc9c905a8f78dc59cb6'
);

function shape(tensor) {
  return Array.isArray(tensor) ? [tensor.length, ...shape(tensor[0])] : [];
}

// Walk coordinates directly. This checks both the fields in the data
// and their ordering without relying on any inverse or strided offsets.
function entries(tensor, coords = []) {
  if (!Array.isArray(tensor)) {
    return [[coords, tensor]];
  }
  return tensor.flatMap((part, i) => entries(part, [...coords, i]));
}

function checkProduct(f, h, g) {
  const sums = new Map();
  const right = entries(h);
  for (const [a, x] of entries(f)) {
    for (const [b, y] of right) {
      const key = a.map((v, i) => v + b[i]).join(',');
      sums.set(key, (sums.get(key) ?? 0) + x * y);
    }
  }
  for (const [point, value] of entries(g)) {
    const key = point.join(',');
    assert.equal(sums.get(key), value, key);
    sums.delete(key);
  }
  assert.equal(sums.size, 0);
}

const inputs = [];
const expected = [];
for (const part of data
  .toString('utf8')
  .split(/# *dimension/u)
  .slice(1)) {
  // Adjacent subarrays in the last example omit a separator.
  const [h, f, g] = part
    .split(/ +[fhg]:/u)
    .slice(1)
    .map((text) => JSON.parse(text.split('#')[0].replace(/\]\s*\[/gu, '],[')));
  checkProduct(f, h, g);
  const dimensions = shape(g);
  assert.equal(dimensions.length, inputs.length / 2 + 1);
  console.log(
    `Verified every coefficient of ${dimensions.join('x')} by convolution`
  );
  for (const [known, answer] of [
    [f, h],
    [h, f],
  ]) {
    inputs.push([
      g.flat(Infinity),
      known.flat(Infinity),
      dimensions,
      shape(known),
    ]);
    expected.push(
      rows(
        dimensions.length === 1 ? [answer] : answer.flat(dimensions.length - 2)
      )
    );
  }
}
assert.equal(inputs.length, 10);
assert.deepEqual(inputs.slice(4, 6), tensorDeconvolution.inputs.slice(0, 2));
const { source, sources, runs } = functionFixture({
  ...tensorDeconvolution,
  inputs,
  expected,
});
for (const [target, body] of Object.entries({
  javascript: source,
  ...sources,
})) {
  const { stdout } = observeProgram(body, target, {});
  assert.equal(stdout, runs[0].stdout, target);
  console.log(`${target}: recovered both factors in all five dimensions`);
}
