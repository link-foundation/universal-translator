// Compare texts in Unicode scalar order

object Main {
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

    def main(args: Array[String]): Unit = {
        println(ut_scalar_compare("😀", ""))
        println(ut_scalar_compare("cat", "catalog"))
        println(ut_scalar_compare("café", "café"))
        println(ut_scalar_compare("é", "é"))
    }
}
