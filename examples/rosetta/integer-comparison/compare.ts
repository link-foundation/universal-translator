import { readLine } from './common-library.ts';

function value(line: string): number {
  const alphabet = '0123456789';
  let total = 0;
  for (let position = 0; position < line.length; position += 1) {
    let digit = 0;
    while (digit < 10) {
      if (line[position] === alphabet[digit]) {
        total = 10 * total + digit;
      }
      digit += 1;
    }
  }
  if (line[0] === '-') {
    return -total;
  }
  return total;
}

const x = value(readLine());
const y = value(readLine());
if (x > y) {
  console.log('greater');
}
if (x < y) {
  console.log('less');
}
if (x === y) {
  console.log('equal');
}
