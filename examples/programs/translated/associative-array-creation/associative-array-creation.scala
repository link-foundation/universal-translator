object Main {
    def main(args: Array[String]): Unit = {
        val colors = CommonLibrary.mapCreate();
        CommonLibrary.mapSet(colors, "blue", 2)
        CommonLibrary.mapSet(colors, "red", 1)
        CommonLibrary.mapSet(colors, "blue", 3)
        println(CommonLibrary.mapSize(colors))
        println(CommonLibrary.mapGet(colors, "blue"))
    }
}
