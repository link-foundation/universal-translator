// Extract a range by scalar position

// Universal Translator Unicode scalar operation: ut_scalar_slice
fun ut_scalar_slice(text: String, start: Int, end: Int): String {
    val first = maxOf(0, start)
    val last = minOf(end, text.codePointCount(0, text.length))
    if (last <= first) return ""
    return text.substring(text.offsetByCodePoints(0, first), text.offsetByCodePoints(0, last))
}

fun main() {
    val input = "a😀éz"
    println(ut_scalar_slice(input, 1, 4))
    println(ut_scalar_slice(input, -2, 2))
    println(ut_scalar_slice(input, 4, 2))
}
