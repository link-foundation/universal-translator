// Reverse the scalar values in a text

// Universal Translator Unicode scalar operation: ut_scalar_characters
fun ut_scalar_characters(text: String): List<String> {
    return text.codePoints().toArray().map { String(Character.toChars(it)) }
}

fun main() {
    val input = "a😀é"
    var reversed = ""
    for (scalar in ut_scalar_characters(input)) {
        reversed = "${scalar}${reversed}"
    }
    println(reversed)
}
