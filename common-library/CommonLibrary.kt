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

fun writeInteger(integer: Long) {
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

fun utWriteFileBytes(path: String, values: LongArray) {
    val data = ByteArray(values.size) {
        require(values[it] in 0L..255L)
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

fun utTryTruncateFile(path: String, size: Int): Boolean = utTryTruncateFile(path, size.toLong())

fun utTryTruncateFile(path: String, size: Long): Boolean {
    if (size < 0 || !utIsFile(path)) return false
    return try {
        Files.newByteChannel(utPath(path), StandardOpenOption.WRITE).use { channel ->
            if (size >= channel.size()) return false
            channel.truncate(size)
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

typealias UtMap = MutableMap<String, Any>

fun utMapCreate() = mutableMapOf<String, Any>()
fun utMapSet(map: MutableMap<String, Any>, key: String, value: Any) { map[key] = value }
fun utMapHas(map: Map<String, Any>, key: String) = map.containsKey(key)
fun utMapSize(map: Map<String, Any>) = map.size

private fun compareKeys(a: String, b: String): Int {
    var i = 0
    while (i < a.length && i < b.length) {
        val x = Character.codePointAt(a, i)
        val y = Character.codePointAt(b, i)
        if (x != y) return x - y
        i += Character.charCount(x)
    }
    return a.length.compareTo(b.length)
}

fun utMapKeys(map: Map<String, Any>) =
    map.keys.sortedWith(Comparator(::compareKeys)).toTypedArray()

fun utStackCreate() = java.util.ArrayDeque<Any>()
fun utStackPush(stack: java.util.Deque<Any>, value: Any) = stack.addLast(value)
fun utStackSize(stack: java.util.Deque<Any>) = stack.size

fun utQueueCreate() = java.util.ArrayDeque<Any>()
fun utQueueEnqueue(queue: java.util.Deque<Any>, value: Any) = queue.addLast(value)
fun utQueueSize(queue: java.util.Deque<Any>) = queue.size

fun utMapGet(items: Map<String, Any>, key: String) = items.getValue(key) as Int
fun utMapGetText(items: Map<String, Any>, key: String) = items.getValue(key) as String
fun utMapGetBoolean(items: Map<String, Any>, key: String) = items.getValue(key) as Boolean
fun utMapGetReal(items: Map<String, Any>, key: String) = items.getValue(key) as Double

fun utStackPop(items: java.util.Deque<Any>) = items.removeLast() as Int
fun utStackPopText(items: java.util.Deque<Any>) = items.removeLast() as String
fun utStackPopBoolean(items: java.util.Deque<Any>) = items.removeLast() as Boolean
fun utStackPopReal(items: java.util.Deque<Any>) = items.removeLast() as Double

fun utStackPeek(items: java.util.Deque<Any>) = items.getLast() as Int
fun utStackPeekText(items: java.util.Deque<Any>) = items.getLast() as String
fun utStackPeekBoolean(items: java.util.Deque<Any>) = items.getLast() as Boolean
fun utStackPeekReal(items: java.util.Deque<Any>) = items.getLast() as Double

fun utQueueDequeue(items: java.util.Deque<Any>) = items.removeFirst() as Int
fun utQueueDequeueText(items: java.util.Deque<Any>) = items.removeFirst() as String
fun utQueueDequeueBoolean(items: java.util.Deque<Any>) = items.removeFirst() as Boolean
fun utQueueDequeueReal(items: java.util.Deque<Any>) = items.removeFirst() as Double

fun utQueuePeek(items: java.util.Deque<Any>) = items.getFirst() as Int
fun utQueuePeekText(items: java.util.Deque<Any>) = items.getFirst() as String
fun utQueuePeekBoolean(items: java.util.Deque<Any>) = items.getFirst() as Boolean
fun utQueuePeekReal(items: java.util.Deque<Any>) = items.getFirst() as Double

typealias UtThreadHandle = java.util.concurrent.FutureTask<Int>
typealias UtTcpListener = java.net.ServerSocket
typealias UtTcpStream = java.net.Socket

fun utThreadStart(worker: () -> Int): UtThreadHandle {
    val task = UtThreadHandle(java.util.concurrent.Callable { worker() })
    Thread(task).start()
    return task
}

fun utThreadJoin(handle: UtThreadHandle): Int = handle.get()
fun utTcpListen(host: String, port: Int) =
    UtTcpListener(port, 50, java.net.InetAddress.getByName(host))
fun utTcpLocalPort(listener: UtTcpListener): Int = listener.localPort
fun utTcpConnect(host: String, port: Int) = UtTcpStream(host, port)
fun utTcpAccept(listener: UtTcpListener): UtTcpStream = listener.accept()
fun utTcpSend(stream: UtTcpStream, text: String) =
    stream.getOutputStream().write(text.toByteArray(Charsets.UTF_8))

fun utTcpReceive(stream: UtTcpStream, count: Int): String {
    val bytes = ByteArray(count)
    java.io.DataInputStream(stream.getInputStream()).readFully(bytes)
    return Charsets.UTF_8.newDecoder().decode(java.nio.ByteBuffer.wrap(bytes)).toString()
}

fun utTcpClose(stream: UtTcpStream) = stream.close()
fun utTcpClose(listener: UtTcpListener) = listener.close()
