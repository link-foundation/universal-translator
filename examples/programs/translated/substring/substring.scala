// Extract a range by scalar position

object Main {
    // Universal Translator Unicode scalar operation: ut_scalar_slice
    def ut_scalar_slice(text: String, start: Long, end: Long): String = {
        val first = java.lang.Math.max(0L, start)
        val last = java.lang.Math.min(end, text.codePointCount(0, text.length).toLong)
        if (last <= first) return ""
        return text.substring(text.offsetByCodePoints(0, first.toInt), text.offsetByCodePoints(0, last.toInt))
    }

    def main(args: Array[String]): Unit = {
        val input: String = "a😀éz"
        println(ut_scalar_slice(input, 1, 4))
        println(ut_scalar_slice(input, -2, 2))
        println(ut_scalar_slice(input, 4, 2))
    }
}
