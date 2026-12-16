// Check if a text reads the same in both directions

object Main {
    // Universal Translator Unicode scalar operation: ut_scalar_length
    def ut_scalar_length(text: String): Long = {
        return text.codePointCount(0, text.length).toLong
    }

    // Universal Translator Unicode scalar operation: ut_scalar_at
    def ut_scalar_at(text: String, index: Long): String = {
        if (index < 0 || index >= text.codePointCount(0, text.length)) return ""
        val offset = text.offsetByCodePoints(0, index.toInt)
        return text.substring(offset, text.offsetByCodePoints(offset, 1))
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

    def palindrome(input: String): String = {
        val size: Long = ut_scalar_length(input)
        for (index <- 0L until size) {
            val first: String = ut_scalar_at(input, index)
            val last: String = ut_scalar_at(input, size - index - 1)
            if (ut_scalar_compare(first, last) != 0) {
                return "no"
            }
        }
        return "yes"
    }

    def main(args: Array[String]): Unit = {
        println(palindrome("😀a😀"))
        println(palindrome("😀ab"))
        println(palindrome(""))
    }
}
