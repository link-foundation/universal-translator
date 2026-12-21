// Copy the entire input file to a new file without changing its bytes.

object Main {
    def main(args: Array[String]): Unit = {
        val contents: String = CommonLibrary.readFile("input.txt")
        CommonLibrary.writeFile("output.txt", contents)
    }
}
