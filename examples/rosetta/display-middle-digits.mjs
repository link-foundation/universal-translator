// The portable program for page 9224 emits an integer or the sentinel -1.
// Decode the three decimal places, including zeros before the first digit.
import { readFileSync } from 'node:fs';

const values = readFileSync(0, 'utf8').trim().split(/\r?\n/u);
for (const value of values) {
  if (!/^(?:-1|\d{1,3})$/u.test(value)) {
    throw new Error('Expected three decimal digits or the error sentinel -1');
  }
  console.log(value === '-1' ? 'error' : value.padStart(3, '0'));
}
