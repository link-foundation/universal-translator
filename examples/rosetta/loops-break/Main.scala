object Main {
    // Universal Translator bounded random operation: ut_random_below2
    private var ut_random_below2_source: java.util.Random = new java.util.Random()

    def ut_random_below2(limit: Long): Long = {
        require(limit > 0 && limit <= Int.MaxValue)
        return ut_random_below2_source.nextInt(limit.toInt).toLong
    }

    def main(args: Array[String]): Unit = {
        _root_.scala.Predef.locally {
            val exit = new _root_.scala.util.control.Breaks
            exit.breakable {
                while (true) {
                    val candidate = ut_random_below2(20L)
                    println(candidate)
                    if (candidate == 10L) {
                        exit.break()
                    }
                    println(ut_random_below2(20L))
                }
            }
        }
    }
}
