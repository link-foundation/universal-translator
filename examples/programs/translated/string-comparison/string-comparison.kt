// Compare texts in Unicode scalar order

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

fun main() {
    println(ut_scalar_compare("😀", ""))
    println(ut_scalar_compare("cat", "catalog"))
    println(ut_scalar_compare("café", "café"))
    println(ut_scalar_compare("é", "é"))
}
