// Stream and file operations of the common library for Kotlin.

fun printLine(text: String) {
    print(text + "\n")
}

fun writeText(text: String) {
    print(text)
}

fun writeInteger(integer: Int) {
    print(integer)
}

fun endLine() {
    print("\n")
}

fun utReadLine(): String {
    val line = java.io.ByteArrayOutputStream()
    while (true) {
        val c = System.`in`.read()
        if (c == -1) return line.toString("UTF-8")
        if (c == 10) return line.toString("UTF-8").removeSuffix("\r")
        line.write(c)
    }
}

fun utReadFileBytes(path: String): IntArray {
    val data = java.io.File(path).readBytes()
    return IntArray(data.size) { data[it].toInt() and 255 }
}

fun utWriteFileBytes(path: String, values: IntArray) {
    val data = ByteArray(values.size) {
        require(values[it] in 0..255)
        values[it].toByte()
    }
    java.io.File(path).writeBytes(data)
}
