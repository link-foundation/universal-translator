// Count non-overlapping occurrences of a substring

// Universal Translator Unicode scalar operation: ut_scalar_length
fun ut_scalar_length(text: String): Int = text.codePointCount(0, text.length)

// Universal Translator Unicode scalar operation: ut_scalar_slice
fun ut_scalar_slice(text: String, start: Int, end: Int): String {
    val first = maxOf(0, start)
    val last = minOf(end, text.codePointCount(0, text.length))
    if (last <= first) return ""
    return text.substring(text.offsetByCodePoints(0, first), text.offsetByCodePoints(0, last))
}

// Universal Translator Unicode scalar operation: ut_scalar_compare
fun ut_scalar_compare(left: String, right: String): Int {
    val a = left.codePoints().iterator()
    val b = right.codePoints().iterator()
    while (a.hasNext() && b.hasNext()) {
        val order = a.nextInt().compareTo(b.nextInt())
        if (order != 0) return order
    }
    return a.hasNext().compareTo(b.hasNext())
}

fun occurrences(haystack: String, needle: String): Int {
    val width = ut_scalar_length(needle)
    if (width == 0) {
        return 0
    }
    var count = 0
    var index = 0
    val size = ut_scalar_length(haystack)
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

fun main() {
    println(occurrences("😀a😀a😀", "😀a"))
    println(occurrences("aaaaa", "aa"))
    println(occurrences("😀", ""))
}
