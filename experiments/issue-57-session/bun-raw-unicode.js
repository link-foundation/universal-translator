import assert from 'node:assert/strict';

const actual = String.raw`é😀`;
const expected = '\u00e9\u{1f600}';

assert.equal(actual, expected);
