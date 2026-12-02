// Compare texts in Unicode scalar order

// Universal Translator Unicode scalar operation: ut_scalar_compare
func ut_scalar_compare(_ left: String, _ right: String) -> Int {
    if left.unicodeScalars.lexicographicallyPrecedes(right.unicodeScalars) { return -1 }
    if right.unicodeScalars.lexicographicallyPrecedes(left.unicodeScalars) { return 1 }
    return 0
}

print(ut_scalar_compare("😀", ""))
print(ut_scalar_compare("cat", "catalog"))
print(ut_scalar_compare("café", "café"))
print(ut_scalar_compare("é", "é"))
