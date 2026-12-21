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

fun utReadCharacter(): String {
    val input = System.`in`
    val lead = input.read()
    if (lead == -1) return ""
    val size = when {
        lead < 128 -> 1
        lead < 224 -> 2
        lead < 240 -> 3
        else -> 4
    }
    val bytes = ByteArray(size)
    bytes[0] = lead.toByte()
    for (index in 1 until size) {
        val next = input.read()
        if (next == -1) throw java.io.EOFException("Truncated UTF-8 character")
        bytes[index] = next.toByte()
    }
    return String(bytes, Charsets.UTF_8)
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

fun utReadFile(path: String): String = java.io.File(path).readText(Charsets.UTF_8)

fun utReadFileLines(path: String): Array<String> {
    val lines = utReadFile(path).split(Regex("\\r?\\n"))
    return (if (lines.last().isEmpty()) lines.dropLast(1) else lines).toTypedArray()
}

fun utWriteFile(path: String, contents: String) {
    java.io.File(path).writeText(contents, Charsets.UTF_8)
}

fun utAppendFile(path: String, contents: String) {
    java.io.File(path).appendText(contents, Charsets.UTF_8)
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
