import { throws } from 'node:assert/strict';
import { expect } from 'test-anywhere';

function throwLayoutError() {
  throw new Error('bad branch layout');
}

// Detect whether this version actually checks the requested error.
try {
  expect(throwLayoutError).toThrow(/immediate consumer/u);
  console.log('test-anywhere accepted a nonmatching expression');
} catch {
  console.log('test-anywhere checked the expression');
}
throws(() => throws(throwLayoutError, /immediate consumer/u), /did not match/u);
console.log('node:assert rejected the mismatch');
