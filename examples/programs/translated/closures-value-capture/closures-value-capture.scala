object Main {
    def makeAdder(offset: Long): (Long) => Long = {
        val scale: Long = 2
        val add: (Long) => Long = (value: Long) => value + offset * scale
        return add
    }

    def main(args: Array[String]): Unit = {
        val addSix: (Long) => Long = makeAdder(3)
        val addTen: (Long) => Long = makeAdder(5)
        println(addSix(10))
        println(addTen(10))
        println(addSix(20))
    }
}
