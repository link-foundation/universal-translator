import { readLine } from './common-library.mjs';

// Universal Translator Unicode scalar operation: ut_scalar_length
// prettier-ignore
function ut_scalar_length(text) {
    return (text.match(/[\uD800-\uDBFF][\uDC00-\uDFFF]|[\s\S]/g) || []).length;
}

// Universal Translator Unicode scalar operation: ut_scalar_at
// prettier-ignore
function ut_scalar_at(text, index) {
    return (text.match(/[\uD800-\uDBFF][\uDC00-\uDFFF]|[\s\S]/g) || [])[index] || "";
}

function decimal(text) {
  const digits = '0123456789';
  let start = 0;
  let sign = 1;
  if (ut_scalar_at(text, 0) === '-') {
    start = 1;
    sign = -1;
  }
  if (ut_scalar_at(text, 0) === '+') {
    start = 1;
  }
  let number = 0;
  for (let index = start; index < ut_scalar_length(text); index += 1) {
    const character = ut_scalar_at(text, index);
    for (let digit = 0; digit < 10; digit += 1) {
      if (character === ut_scalar_at(digits, digit)) {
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
