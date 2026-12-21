// Compare every possible 3x3 neighbourhood and every interaction of
// the four interior pixels of a 4x4 raster, including all border values.
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import {
  skeleton,
  thinning,
} from '../../examples/rosetta/priority/thinning.mjs';

const thin = runInNewContext(`${thinning.javascript}\nthin`, {});
for (const width of [3, 4]) {
  const size = width * width;
  for (let mask = 0; mask < 2 ** size; mask++) {
    const bits = mask.toString(2).padStart(size, '0');
    const rows = Array.from({ length: width }, (_, y) =>
      bits.slice(y * width, (y + 1) * width)
    );
    const actual = thin(Array.from(bits, Number), width);
    assert.equal(actual, skeleton(rows), bits);
    assert.equal(skeleton(actual.split('\n')), actual, bits);
  }
  console.log(`${2 ** size} rasters of width ${width} agree and stabilize`);
}
