// Extract a range by scalar position

// Universal Translator Unicode scalar operation: ut_scalar_slice
// prettier-ignore
function ut_scalar_slice(text: string, start: number, end: number) {
    return (text.match(/[\uD800-\uDBFF][\uDC00-\uDFFF]|[\s\S]/g) || []).slice(Math.max(0, start), Math.max(0, end)).join("");
}

const input = "a😀éz";
console.log(ut_scalar_slice(input, 1, 4));
console.log(ut_scalar_slice(input, -2, 2));
console.log(ut_scalar_slice(input, 4, 2));
