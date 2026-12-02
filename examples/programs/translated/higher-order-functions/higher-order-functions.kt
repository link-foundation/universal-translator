fun double(value: Int): Int {
    return value * 2
}

fun applyTwice(callback: (Int) -> Int, value: Int): Int {
    return callback(callback(value))
}

fun main() {
    val operation = ::double
    println(applyTwice(operation, 7))
    println(applyTwice(fun(value: Int): Int {
        return value + 3
    }, 7))
}
