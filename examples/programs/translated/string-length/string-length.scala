// Count the scalar values in a text

object Main {
    // Universal Translator Unicode scalar operation: ut_scalar_length
    def ut_scalar_length(text: String): Long = {
        return text.codePointCount(0, text.length).toLong
    }

    def main(args: Array[String]): Unit = {
        val input: String = "a😀é"
        println(ut_scalar_length(input))
        println(ut_scalar_length(""))
    }
}
