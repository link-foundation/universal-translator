// Extract a range by scalar position

// Universal Translator Unicode scalar operation: ut_scalar_slice
String ut_scalar_slice(String text, long start, long end) {
    long first = Math.max(0L, start)
    long last = Math.min(end, (long) text.codePointCount(0, text.length()))
    if (last <= first) return ""
    return text.substring(text.offsetByCodePoints(0, (int) first), text.offsetByCodePoints(0, (int) last))
}

String input = "a😀éz"
println(ut_scalar_slice(input, 1, 4))
println(ut_scalar_slice(input, -2, 2))
println(ut_scalar_slice(input, 4, 2))
