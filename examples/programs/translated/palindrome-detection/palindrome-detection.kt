// Check if a text reads the same in both directions

// Universal Translator Unicode scalar operation: ut_scalar_length
fun ut_scalar_length(text: String): Int = text.codePointCount(0, text.length)

// Universal Translator Unicode scalar operation: ut_scalar_at
fun ut_scalar_at(text: String, index: Int): String {
    if (index < 0 || index >= text.codePointCount(0, text.length)) return ""
    return String(Character.toChars(text.codePointAt(text.offsetByCodePoints(0, index))))
}

// Universal Translator Unicode scalar operation: ut_scalar_compare
fun ut_scalar_compare(left: String, right: String): Int {
    val a = left.codePoints().iterator()
    val b = right.codePoints().iterator()
    while (a.hasNext() && b.hasNext()) {
        val order = a.nextInt().compareTo(b.nextInt())
        if (order != 0) return order
    }
    return a.hasNext().compareTo(b.hasNext())
}

fun palindrome(input: String): String {
    val size = ut_scalar_length(input)
    for (index in 0 until size) {
        val first = ut_scalar_at(input, index)
        val last = ut_scalar_at(input, size - index - 1)
        if (ut_scalar_compare(first, last) != 0) {
            return "no"
        }
    }
    return "yes"
}

fun main() {
    println(palindrome("😀a😀"))
    println(palindrome("😀ab"))
    println(palindrome(""))
}
