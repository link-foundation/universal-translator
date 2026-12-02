object Main {
    def square(value: Long): Long = {
        return value * value
    }

    def addOne(value: Long): Long = {
        return value + 1
    }

    def compose(outer: (Long) => Long, inner: (Long) => Long): (Long) => Long = {
        return (value: Long) => outer(inner(value))
    }

    def main(args: Array[String]): Unit = {
        val squareAfterAdd: (Long) => Long = compose(square _, addOne _)
        val addAfterSquare: (Long) => Long = compose(addOne _, square _)
        println(squareAfterAdd(4))
        println(addAfterSquare(4))
        println(compose(squareAfterAdd, addAfterSquare)(2))
    }
}
