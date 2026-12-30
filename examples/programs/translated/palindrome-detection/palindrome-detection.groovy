// Check if a text reads the same in both directions

// Universal Translator Unicode scalar operation: ut_scalar_length
long ut_scalar_length(String text) {
    return text.codePointCount(0, text.length())
}

// Universal Translator Unicode scalar operation: ut_scalar_at
String ut_scalar_at(String text, long index) {
    if (index < 0 || index >= text.codePointCount(0, text.length())) return ""
    int offset = text.offsetByCodePoints(0, (int) index)
    return text.substring(offset, text.offsetByCodePoints(offset, 1))
}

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

String palindrome(String input) {
    long size = ut_scalar_length(input)
    for (index in ({ it[0]..<it.max() })([0, size])) {
        String first = ut_scalar_at(input, index)
        String last = ut_scalar_at(input, size - index - 1)
        if (ut_scalar_compare(first, last) != 0) {
            return "no"
        }
    }
    return "yes"
}

println(palindrome("😀a😀"))
println(palindrome("😀ab"))
println(palindrome(""))
