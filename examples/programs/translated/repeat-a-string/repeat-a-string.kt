// Repeat a text a given number of times
fun repeat(text: String, count: Int): String {
    var result = ""
    for (index in 0 until count) {
        result = "${result}${text}"
    }
    return result
}

fun main() {
    println(repeat("ha", 5))
    println(repeat("*", 3))
}
