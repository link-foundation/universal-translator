// Count non-overlapping occurrences of a substring

// Universal Translator Unicode scalar operation: ut_scalar_length
// prettier-ignore
function ut_scalar_length(text) {
    return (text.match(/[\uD800-\uDBFF][\uDC00-\uDFFF]|[\s\S]/g) || []).length;
}

// Universal Translator Unicode scalar operation: ut_scalar_slice
// prettier-ignore
function ut_scalar_slice(text, start, end) {
    return (text.match(/[\uD800-\uDBFF][\uDC00-\uDFFF]|[\s\S]/g) || []).slice(Math.max(0, start), Math.max(0, end)).join("");
}

// Universal Translator Unicode scalar operation: ut_scalar_compare
// prettier-ignore
/* eslint-disable no-var -- This runtime helper also runs in ES5. */
function ut_scalar_compare(left, right) {
    var a = left.match(/[\uD800-\uDBFF][\uDC00-\uDFFF]|[\s\S]/g) || [];
    var b = right.match(/[\uD800-\uDBFF][\uDC00-\uDFFF]|[\s\S]/g) || [];
    function scalar(character) {
        var high = character.charCodeAt(0);
        return character.length === 1 ? high
            : (high - 0xD800) * 0x400 + character.charCodeAt(1) - 0xDC00 + 0x10000;
    }
    for (var index = 0; index < Math.min(a.length, b.length); index++) {
        var order = scalar(a[index]) - scalar(b[index]);
        if (order !== 0) {
            return order < 0 ? -1 : 1;
        }
    }
    return a.length < b.length ? -1 : a.length > b.length ? 1 : 0;
}
/* eslint-enable no-var */

function occurrences(haystack, needle) {
  const width = ut_scalar_length(needle);
  if (width === 0) {
    return 0;
  }
  let count = 0;
  let index = 0;
  const size = ut_scalar_length(haystack);
  while (index + width <= size) {
    if (
      ut_scalar_compare(
        ut_scalar_slice(haystack, index, index + width),
        needle
      ) === 0
    ) {
      count = count + 1;
      index = index + width;
    } else {
      index = index + 1;
    }
  }
  return count;
}

console.log(occurrences('😀a😀a😀', '😀a'));
console.log(occurrences('aaaaa', 'aa'));
console.log(occurrences('😀', ''));
