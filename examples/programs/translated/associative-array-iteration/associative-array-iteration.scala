object Main {
    def main(args: Array[String]): Unit = {
        val colors = CommonLibrary.mapCreate();
        CommonLibrary.mapSet(colors, "red", 3)
        CommonLibrary.mapSet(colors, "blue", 2)
        CommonLibrary.mapSet(colors, "amber", 1)
        val keys: Array[String] = CommonLibrary.mapKeys(colors)
        for (key <- keys) {
            println(s"${key} ${CommonLibrary.mapGet(colors, key)}")
        }
    }
}
