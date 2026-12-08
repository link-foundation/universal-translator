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

function isPalindrome(text) {
  const size = ut_scalar_length(text);
  for (let index = 0; index < size; index++) {
    if (ut_scalar_at(text, index) !== ut_scalar_at(text, size - index - 1)) {
      return 'no';
    }
  }
  return 'yes';
}

console.log(isPalindrome(readLine()));
