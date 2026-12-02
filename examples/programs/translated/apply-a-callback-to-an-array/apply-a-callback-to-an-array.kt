fun applyToEach(callback: (Int) -> Int) {
    val values = intArrayOf(1, 2, 3)
    for (value in values) {
        println(callback(value))
    }
}

fun main() {
    applyToEach(fun(value: Int): Int {
        return value * 3
    })
}
