// Check if a text reads the same in both directions

// Universal Translator Unicode scalar operation: ut_scalar_length
func ut_scalar_length(_ text: String) -> Int {
    return text.unicodeScalars.count
}

// Universal Translator Unicode scalar operation: ut_scalar_at
func ut_scalar_at(_ text: String, _ index: Int) -> String {
    return index < 0 ? "" : (text.unicodeScalars.dropFirst(index).first.map { String($0) } ?? "")
}

// Universal Translator Unicode scalar operation: ut_scalar_compare
func ut_scalar_compare(_ left: String, _ right: String) -> Int {
    if left.unicodeScalars.lexicographicallyPrecedes(right.unicodeScalars) { return -1 }
    if right.unicodeScalars.lexicographicallyPrecedes(left.unicodeScalars) { return 1 }
    return 0
}

func palindrome(_ input: String) -> String {
    let size = ut_scalar_length(input)
    for index in ({ (lo: Int, hi: Int) in lo..<Swift.max(lo, hi) })(0, size) {
        let first = ut_scalar_at(input, index)
        let last = ut_scalar_at(input, size - index - 1)
        if ut_scalar_compare(first, last) != 0 {
            return "no"
        }
    }
    return "yes"
}

print(palindrome("😀a😀"))
print(palindrome("😀ab"))
print(palindrome(""))
