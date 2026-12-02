fun makeAdder(offset: Int): (Int) -> Int {
    val scale = 2
    val add = fun(value: Int): Int {
        return value + offset * scale
    }
    return add
}

fun main() {
    val addSix = makeAdder(3)
    val addTen = makeAdder(5)
    println(addSix(10))
    println(addTen(10))
    println(addSix(20))
}
