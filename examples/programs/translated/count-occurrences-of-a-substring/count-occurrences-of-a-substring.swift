// Count non-overlapping occurrences of a substring

// Universal Translator Unicode scalar operation: ut_scalar_length
func ut_scalar_length(_ text: String) -> Int {
    return text.unicodeScalars.count
}

// Universal Translator Unicode scalar operation: ut_scalar_slice
func ut_scalar_slice(_ text: String, _ start: Int, _ end: Int) -> String {
    let first = max(0, start)
    if end <= first { return "" }
    return String(String.UnicodeScalarView(text.unicodeScalars.dropFirst(first).prefix(end - first)))
}

// Universal Translator Unicode scalar operation: ut_scalar_compare
func ut_scalar_compare(_ left: String, _ right: String) -> Int {
    if left.unicodeScalars.lexicographicallyPrecedes(right.unicodeScalars) { return -1 }
    if right.unicodeScalars.lexicographicallyPrecedes(left.unicodeScalars) { return 1 }
    return 0
}

func occurrences(_ haystack: String, _ needle: String) -> Int {
    let width = ut_scalar_length(needle)
    if width == 0 {
        return 0
    }
    var count = 0
    var index = 0
    let size = ut_scalar_length(haystack)
    while index + width <= size {
        if ut_scalar_compare(ut_scalar_slice(haystack, index, index + width), needle) == 0 {
            count += 1
            index += width
        } else {
            index += 1
        }
    }
    return count
}

print(occurrences("😀a😀a😀", "😀a"))
print(occurrences("aaaaa", "aa"))
print(occurrences("😀", ""))
