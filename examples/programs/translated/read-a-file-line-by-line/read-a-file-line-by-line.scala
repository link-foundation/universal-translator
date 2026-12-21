// Print each line of a UTF-8 file.

object Main {
    def main(args: Array[String]): Unit = {
        val lines: Array[String] = CommonLibrary.readFileLines("input.txt")
        for (line <- lines) {
            println(line)
        }
    }
}
