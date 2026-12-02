// Compare texts in Unicode scalar order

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

console.log(ut_scalar_compare('😀', ''));
console.log(ut_scalar_compare('cat', 'catalog'));
console.log(ut_scalar_compare('café', 'café'));
console.log(ut_scalar_compare('é', 'é'));
