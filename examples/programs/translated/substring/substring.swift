// Extract a range by scalar position

// Universal Translator Unicode scalar operation: ut_scalar_slice
func ut_scalar_slice(_ text: String, _ start: Int, _ end: Int) -> String {
    let first = max(0, start)
    if end <= first { return "" }
    return String(String.UnicodeScalarView(text.unicodeScalars.dropFirst(first).prefix(end - first)))
}

let input = "a😀éz"
print(ut_scalar_slice(input, 1, 4))
print(ut_scalar_slice(input, -2, 2))
print(ut_scalar_slice(input, 4, 2))
