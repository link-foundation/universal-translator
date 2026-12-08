import { readLine } from './common-library.mjs';

function decimal(text) {
  const digits = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
  let start = 0;
  let sign = 1;
  if (text[0] === '-') {
    start = 1;
    sign = -1;
  }
  if (text[0] === '+') {
    start = 1;
  }
  let number = 0;
  for (let index = start; index < text.length; index += 1) {
    const character = text[index];
    for (let digit = 0; digit < 10; digit += 1) {
      if (character === digits[digit]) {
        number = number * 10 + sign * digit;
      }
    }
  }
  return number;
}

const first = decimal(readLine());
const second = decimal(readLine());
if (first < second) {
  console.log('less');
}
if (first === second) {
  console.log('equal');
}
if (first > second) {
  console.log('greater');
}
