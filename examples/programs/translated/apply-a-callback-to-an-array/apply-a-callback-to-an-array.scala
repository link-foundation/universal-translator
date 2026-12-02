object Main {
    def applyToEach(callback: (Long) => Long): Unit = {
        val values: Array[Long] = Array(1, 2, 3)
        for (value <- values) {
            println(callback(value))
        }
    }

    def main(args: Array[String]): Unit = {
        applyToEach((value: Long) => value * 3)
    }
}
