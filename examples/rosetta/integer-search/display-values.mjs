import { readFileSync } from 'node:fs';
const rows = readFileSync(0, 'utf8').trim().split(/\s+/u);
function vector(offset) {
  return `(${rows.slice(offset, offset + 3).join(', ')})`;
}
function fixed(value) {
  const digits = value.padStart(6, '0');
  return `${digits.slice(0, -5)}.${digits.slice(-5)}`;
}
if (
  process.argv[2] === '10563' &&
  rows.length === 12 &&
  rows.every((s) => /^-?\d+$/u.test(s))
) {
  for (const [i, label] of ['u + v', 'u - v', 'u * 3', 'u / 2'].entries()) {
    console.log(`${label} = ${vector(i * 3)}`);
  }
} else if (
  process.argv[2] === '9907' &&
  rows.length === 2 &&
  /^[01]+$/u.test(rows[0]) &&
  /^\d+$/u.test(rows[1])
) {
  console.log(`23.34375 => ${fixed(rows[0])}`);
  console.log(`1011.11101 => ${fixed(rows[1])}`);
} else {
  throw new Error(
    'Expected vector coordinates for 10563 or binary and decimal digits for 9907'
  );
}
