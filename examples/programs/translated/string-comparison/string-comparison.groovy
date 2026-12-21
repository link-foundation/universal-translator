// Compare texts in Unicode scalar order

// Universal Translator Unicode scalar operation: ut_scalar_compare
long ut_scalar_compare(String left, String right) {
    int offset = 0
    while (offset < left.length() && offset < right.length()) {
        int a = left.codePointAt(offset)
        int b = right.codePointAt(offset)
        if (a != b) return a < b ? -1L : 1L
        offset += Character.charCount(a)
    }
    return Integer.compare(left.length(), right.length())
}

println(ut_scalar_compare("😀", ""))
println(ut_scalar_compare("cat", "catalog"))
println(ut_scalar_compare("café", "café"))
println(ut_scalar_compare("é", "é"))
