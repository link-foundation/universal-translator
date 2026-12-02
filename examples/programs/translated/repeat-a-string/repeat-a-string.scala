object Main {
    // Repeat a text a given number of times
    def repeat(text: String, count: Long): String = {
        var result: String = ""
        for (index <- 0L until count) {
            result = s"${result}${text}"
        }
        return result
    }

    def main(args: Array[String]): Unit = {
        println(repeat("ha", 5))
        println(repeat("*", 3))
    }
}
