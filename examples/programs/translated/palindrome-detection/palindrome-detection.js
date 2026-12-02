// Check if a text reads the same in both directions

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

function palindrome(input) {
    const size = ut_scalar_length(input);
    for (let index = 0; index < size; index++) {
        const first = ut_scalar_at(input, index);
        const last = ut_scalar_at(input, size - index - 1);
        if (ut_scalar_compare(first, last) !== 0) {
            return "no";
        }
    }
    return "yes";
}

console.log(palindrome("😀a😀"));
console.log(palindrome("😀ab"));
console.log(palindrome(""));
