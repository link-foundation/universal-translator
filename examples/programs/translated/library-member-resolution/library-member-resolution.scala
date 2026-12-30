object Main {
    // Universal Translator UTF-16 operation: ut_utf16_length
    def ut_utf16_length(text: String): Long = {
        return text.length.toLong
    }

    def main(args: Array[String]): Unit = {
        // Find an absolute value and count the elements of an array and a string.
        val signedValue: Long = -4
        val items: Array[Long] = Array(1, 2, 3)
        val text: String = "a😀"
        println(math.abs(signedValue))
        println(items.length)
        println(ut_utf16_length(text))
    }
}
