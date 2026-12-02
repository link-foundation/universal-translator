// Reverse the scalar values in a text

// Universal Translator Unicode scalar operation: ut_scalar_characters
// prettier-ignore
function ut_scalar_characters(text: string) {
    return text.match(/[\uD800-\uDBFF][\uDC00-\uDFFF]|[\s\S]/g) || [];
}

const input = "a😀é";
let reversed = "";
const characters = ut_scalar_characters(input);
for (const scalar of characters) {
    reversed = `${scalar}${reversed}`;
}
console.log(reversed);
