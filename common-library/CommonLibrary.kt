// Stream and file operations of the common library for Kotlin.

import java.nio.file.Files
import java.nio.file.StandardOpenOption

private lateinit var utLauncherArguments: Array<String>
private lateinit var utLauncherClass: String

fun utSetProcessArguments(values: Array<String>) {
    utLauncherArguments = values.copyOf()
    utLauncherClass = Thread.currentThread().stackTrace.first { it.methodName == "main" }.className
}

fun utProcessArguments(includeProgram: Boolean): Array<String> =
    if (includeProgram) arrayOf(utLauncherClass) + utLauncherArguments else utLauncherArguments.copyOf()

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

private fun utPath(path: String) = java.io.File(path).toPath()

fun utIsFile(path: String): Boolean = Files.isRegularFile(utPath(path))
fun utIsDirectory(path: String): Boolean = Files.isDirectory(utPath(path))
fun utIsSymlink(path: String): Boolean = Files.isSymbolicLink(utPath(path))
fun utRealPath(path: String): String = utPath(path).toRealPath().toString()
fun utFileSize(path: String): Int = Math.toIntExact(Files.size(utPath(path)))

fun utListDirectory(path: String): Array<String> {
    val names = java.io.File(path).list() ?: throw java.io.IOException(path)
    names.sortWith(Comparator { a, b ->
        var i = 0
        while (i < a.length && i < b.length) {
            val x = a.codePointAt(i)
            val y = b.codePointAt(i)
            if (x != y) return@Comparator x - y
            i += Character.charCount(x)
        }
        a.length - b.length
    })
    return names
}

fun utMakeDirectory(path: String) {
    if (!utIsDirectory(path)) Files.createDirectory(utPath(path))
}

fun utRemoveDirectory(path: String) {
    require(utIsDirectory(path) && !utIsSymlink(path))
    Files.delete(utPath(path))
}

fun utRemoveFile(path: String) {
    require(utIsSymlink(path) || !utIsDirectory(path))
    Files.delete(utPath(path))
}

fun utRenamePath(path: String, destination: String) {
    Files.move(utPath(path), utPath(destination))
}

fun utTryTruncateFile(path: String, size: Int): Boolean {
    if (size < 0 || !utIsFile(path)) return false
    return try {
        Files.newByteChannel(utPath(path), StandardOpenOption.WRITE).use { channel ->
            if (size >= channel.size()) return false
            channel.truncate(size.toLong())
        }
        true
    } catch (error: java.io.IOException) {
        false
    }
}

fun utAppendValue(values: IntArray, item: Int) = values + item
fun utAppendValue(values: LongArray, item: Long) = values + item
fun utAppendValue(values: DoubleArray, item: Double) = values + item
fun utAppendValue(values: Array<String>, item: String) = values + item
