// Universal Translator UTF-16 operation: ut_utf16_length
fun ut_utf16_length(text: String): Int {
    return text.length
}

fun main() {
    // Find an absolute value and count the elements of an array and a string.
    val signedValue = -4
    val items = intArrayOf(1, 2, 3)
    val text = "a😀"
    println(kotlin.math.abs(signedValue))
    println(items.size)
    println(ut_utf16_length(text))
}
