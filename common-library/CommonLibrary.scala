// Stream and file operations of the common library for Scala.
object CommonLibrary {
    def printLine(text: String): Unit = print(text + "\n")

    def writeText(text: String): Unit = print(text)

    def writeInteger(integer: Long): Unit = print(integer)

    def endLine(): Unit = print("\n")

    def readLine(): String = {
        val line = new java.io.ByteArrayOutputStream()
        var c = System.in.read()
        while (c != -1 && c != 10) {
            line.write(c)
            c = System.in.read()
        }
        val text = line.toString("UTF-8")
        if (c == 10 && text.endsWith("\r")) text.substring(0, text.length - 1) else text
    }

    def readFileBytes(path: String): Array[Long] = {
        val data = java.nio.file.Files.readAllBytes(new java.io.File(path).toPath)
        data.map(value => value.toLong & 255L)
    }

    def writeFileBytes(path: String, values: Array[Long]): Unit = {
        val data = values.map { value =>
            require(value >= 0 && value <= 255)
            value.toByte
        }
        java.nio.file.Files.write(new java.io.File(path).toPath, data)
    }
}
