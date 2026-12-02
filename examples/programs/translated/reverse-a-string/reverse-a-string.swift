// Reverse the scalar values in a text

// Universal Translator Unicode scalar operation: ut_scalar_characters
func ut_scalar_characters(_ text: String) -> [String] {
    return text.unicodeScalars.map { String($0) }
}

let input = "a😀é"
var reversed = ""
let characters = ut_scalar_characters(input)
for scalar in characters {
    reversed = "\(scalar)\(reversed)"
}
print(reversed)
