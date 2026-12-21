// Count non-overlapping occurrences of a substring

// Universal Translator Unicode scalar operation: ut_scalar_length
long ut_scalar_length(String text) {
    return text.codePointCount(0, text.length())
}

// Universal Translator Unicode scalar operation: ut_scalar_slice
String ut_scalar_slice(String text, long start, long end) {
    long first = Math.max(0L, start)
    long last = Math.min(end, (long) text.codePointCount(0, text.length()))
    if (last <= first) return ""
    return text.substring(text.offsetByCodePoints(0, (int) first), text.offsetByCodePoints(0, (int) last))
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

long occurrences(String haystack, String needle) {
    long width = ut_scalar_length(needle)
    if (width == 0) {
        return 0
    }
    long count = 0
    long index = 0
    long size = ut_scalar_length(haystack)
    while (index + width <= size) {
        if (ut_scalar_compare(ut_scalar_slice(haystack, index, index + width), needle) == 0) {
            count += 1
            index += width
        } else {
            index += 1
        }
    }
    return count
}

println(occurrences("😀a😀a😀", "😀a"))
println(occurrences("aaaaa", "aa"))
println(occurrences("😀", ""))
