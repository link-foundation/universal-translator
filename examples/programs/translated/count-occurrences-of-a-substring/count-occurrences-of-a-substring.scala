// Count non-overlapping occurrences of a substring

object Main {
    // Universal Translator Unicode scalar operation: ut_scalar_length
    def ut_scalar_length(text: String): Long = {
        return text.codePointCount(0, text.length).toLong
    }

    // Universal Translator Unicode scalar operation: ut_scalar_slice
    def ut_scalar_slice(text: String, start: Long, end: Long): String = {
        val first = java.lang.Math.max(0L, start)
        val last = java.lang.Math.min(end, text.codePointCount(0, text.length).toLong)
        if (last <= first) return ""
        return text.substring(text.offsetByCodePoints(0, first.toInt), text.offsetByCodePoints(0, last.toInt))
    }

    // Universal Translator Unicode scalar operation: ut_scalar_compare
    def ut_scalar_compare(left: String, right: String): Long = {
        var offset = 0
        while (offset < left.length && offset < right.length) {
            val a = left.codePointAt(offset)
            val b = right.codePointAt(offset)
            if (a != b) return if (a < b) -1L else 1L
            offset += java.lang.Character.charCount(a)
        }
        return if (left.length == right.length) 0L else if (left.length < right.length) -1L else 1L
    }

    def occurrences(haystack: String, needle: String): Long = {
        val width: Long = ut_scalar_length(needle)
        if (width == 0) {
            return 0
        }
        var count: Long = 0
        var index: Long = 0
        val size: Long = ut_scalar_length(haystack)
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

    def main(args: Array[String]): Unit = {
        println(occurrences("😀a😀a😀", "😀a"))
        println(occurrences("aaaaa", "aa"))
        println(occurrences("😀", ""))
    }
}
