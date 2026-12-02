// Reverse the scalar values in a text

// Universal Translator Unicode scalar operation: ut_scalar_characters
fun ut_scalar_characters(text: String): List<String> {
    return text.codePoints().toArray().map { String(Character.toChars(it)) }
}

fun main() {
    val input = "a😀é"
    var reversed = ""
    val characters = ut_scalar_characters(input)
    for (scalar in characters) {
        reversed = "${scalar}${reversed}"
    }
    println(reversed)
}
