fun square(value: Int): Int {
    return value * value
}

fun addOne(value: Int): Int {
    return value + 1
}

fun compose(outer: (Int) -> Int, inner: (Int) -> Int): (Int) -> Int {
    return fun(value: Int): Int {
        return outer(inner(value))
    }
}

fun main() {
    val squareAfterAdd = compose(::square, ::addOne)
    val addAfterSquare = compose(::addOne, ::square)
    println(squareAfterAdd(4))
    println(addAfterSquare(4))
    println(compose(squareAfterAdd, addAfterSquare)(2))
}
