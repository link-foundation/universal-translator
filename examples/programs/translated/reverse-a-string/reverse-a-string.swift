// Reverse the scalar values in a text

// Universal Translator Unicode scalar operation: ut_scalar_characters
func ut_scalar_characters(_ text: String) -> [String] {
    return text.unicodeScalars.map { String($0) }
}

let input = "a😀é"
var reversed = ""
for scalar in ut_scalar_characters(input) {
    reversed = "\(scalar)\(reversed)"
}
print(reversed)
