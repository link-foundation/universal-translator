object Main {
    def count(): Long = {
        return 6 * 7
    }

    def double(): Long = {
        return 2 * 11
    }

    def startCount(): UtThreadHandle = {
        return CommonLibrary.threadStart(count _)
    }

    def collect(worker: UtThreadHandle): Long = {
        return CommonLibrary.threadJoin(worker)
    }

    def main(args: Array[String]): Unit = {
        val first: UtThreadHandle = startCount()
        val second: UtThreadHandle = CommonLibrary.threadStart(double _)
        println(collect(first))
        println(CommonLibrary.threadJoin(second))
    }
}
