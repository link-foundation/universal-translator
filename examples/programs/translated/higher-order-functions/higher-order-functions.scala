object Main {
    def double(value: Long): Long = {
        return value * 2
    }

    def applyTwice(callback: (Long) => Long, value: Long): Long = {
        return callback(callback(value))
    }

    def main(args: Array[String]): Unit = {
        val operation: (Long) => Long = double _
        println(applyTwice(operation, 7))
        println(applyTwice((value: Long) => value + 3, 7))
    }
}
