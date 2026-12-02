// Count the scalar values in a text

// Universal Translator Unicode scalar operation: ut_scalar_length
// prettier-ignore
function ut_scalar_length(text: string) {
    return (text.match(/[\uD800-\uDBFF][\uDC00-\uDFFF]|[\s\S]/g) || []).length;
}

const input = "a😀é";
console.log(ut_scalar_length(input));
console.log(ut_scalar_length(""));
