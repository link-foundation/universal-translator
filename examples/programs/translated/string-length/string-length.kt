// Count the scalar values in a text

// Universal Translator Unicode scalar operation: ut_scalar_length
fun ut_scalar_length(text: String): Int = text.codePointCount(0, text.length)

fun main() {
    val input = "a😀é"
    println(ut_scalar_length(input))
    println(ut_scalar_length(""))
}
