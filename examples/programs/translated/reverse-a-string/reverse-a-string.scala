// Reverse the scalar values in a text

object Main {
    // Universal Translator Unicode scalar operation: ut_scalar_characters
    def ut_scalar_characters(text: String): Array[String] = {
        val result = new Array[String](text.codePointCount(0, text.length))
        var offset = 0
        var i = 0
        while (i < result.length) {
            val next = text.offsetByCodePoints(offset, 1)
            result(i) = text.substring(offset, next)
            offset = next
            i += 1
        }
        return result
    }

    def main(args: Array[String]): Unit = {
        val input: String = "a😀é"
        var reversed: String = ""
        val characters: Array[String] = ut_scalar_characters(input)
        for (scalar <- characters) {
            reversed = s"${scalar}${reversed}"
        }
        println(reversed)
    }
}
