// Stream and file operations of the common library for Scala.
object CommonLibrary {
    def printLine(text: String): Unit = print(text + "\n")

    def writeText(text: String): Unit = print(text)

    def writeInteger(integer: Long): Unit = print(integer)

    def endLine(): Unit = print("\n")

    def readCharacter(): String = {
        val lead = System.in.read()
        if (lead == -1) return ""
        val width = if (lead < 128) 1 else if (lead < 224) 2 else if (lead < 240) 3 else 4
        val bytes = new Array[Byte](width)
        bytes(0) = lead.toByte
        new java.io.DataInputStream(System.in).readFully(bytes, 1, width - 1)
        new String(bytes, "UTF-8")
    }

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

    def readFile(path: String): String =
        new String(java.nio.file.Files.readAllBytes(new java.io.File(path).toPath), "UTF-8")

    def readFileLines(path: String): Array[String] = {
        val lines = readFile(path).split("\\r?\\n", -1)
        if (lines.last == "") lines.dropRight(1) else lines
    }

    def writeFile(path: String, contents: String): Unit = {
        java.nio.file.Files.write(new java.io.File(path).toPath, contents.getBytes("UTF-8"))
    }

    def appendFile(path: String, contents: String): Unit = {
        import java.nio.file.StandardOpenOption.{APPEND, CREATE}
        java.nio.file.Files.write(new java.io.File(path).toPath, contents.getBytes("UTF-8"), CREATE, APPEND)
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
