// Count the scalar values in a text

// Universal Translator Unicode scalar operation: ut_scalar_length
func ut_scalar_length(_ text: String) -> Int {
    return text.unicodeScalars.count
}

let input = "a😀é"
print(ut_scalar_length(input))
print(ut_scalar_length(""))
