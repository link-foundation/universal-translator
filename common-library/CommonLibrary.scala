// Stream and file operations of the common library for Scala.
object CommonLibrary {
    private var launcherArguments: Array[String] = Array.empty[String]

    def setProcessArguments(values: Array[String]): Unit = {
        launcherArguments = values.clone()
    }

    def processArguments(includeProgram: Boolean): Array[String] = {
        val offset = if (includeProgram) 1 else 0
        val result = new Array[String](launcherArguments.length + offset)
        if (includeProgram) result(0) = "Main"
        System.arraycopy(launcherArguments, 0, result, offset, launcherArguments.length)
        result
    }

    def appendValue(values: Array[Long], item: Long): Array[Long] = {
        val result = java.util.Arrays.copyOf(values, values.length + 1)
        result(values.length) = item
        result
    }

    def appendValue(values: Array[Double], item: Double): Array[Double] = {
        val result = java.util.Arrays.copyOf(values, values.length + 1)
        result(values.length) = item
        result
    }

    def appendValue(values: Array[String], item: String): Array[String] = {
        val result = java.util.Arrays.copyOf(values, values.length + 1)
        result(values.length) = item
        result
    }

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

    import java.nio.file.{Files, StandardOpenOption}

    private def entry(path: String) = new java.io.File(path).toPath

    def isFile(path: String): Boolean = Files.isRegularFile(entry(path))
    def isDirectory(path: String): Boolean = Files.isDirectory(entry(path))
    def isSymlink(path: String): Boolean = Files.isSymbolicLink(entry(path))
    def realPath(path: String): String = entry(path).toRealPath().toString
    def fileSize(path: String): Long = Files.size(entry(path))

    private def scalarOrder(a: String, b: String): Boolean = {
        var i = 0
        while (i < a.length && i < b.length) {
            val x = a.codePointAt(i)
            val y = b.codePointAt(i)
            if (x != y) return x < y
            i += java.lang.Character.charCount(x)
        }
        a.length < b.length
    }

    def listDirectory(path: String): Array[String] = {
        val names = new java.io.File(path).list()
        if (names == null) throw new java.io.IOException(path)
        names.sortWith(scalarOrder)
    }

    def makeDirectory(path: String): Unit = {
        if (!isDirectory(path)) Files.createDirectory(entry(path))
    }

    def removeDirectory(path: String): Unit = {
        require(isDirectory(path) && !isSymlink(path))
        Files.delete(entry(path))
    }

    def removeFile(path: String): Unit = {
        require(isSymlink(path) || !isDirectory(path))
        Files.delete(entry(path))
    }

    def renamePath(path: String, destination: String): Unit = {
        Files.move(entry(path), entry(destination))
    }

    def tryTruncateFile(path: String, size: Long): Boolean = {
        if (size < 0 || !isFile(path)) return false
        try {
            val channel = Files.newByteChannel(entry(path), StandardOpenOption.WRITE)
            try {
                if (size >= channel.size()) return false
                channel.truncate(size)
                true
            } finally channel.close()
        } catch {
            case _: java.io.IOException => false
        }
    }

    type UtMap = java.util.HashMap[String, Any]
    type UtSequence = java.util.ArrayDeque[Any]
    def mapCreate(): UtMap = new UtMap()
    def mapSet(items: UtMap, key: String, item: Any): Unit = { items.put(key, item); () }
    def mapHas(items: UtMap, key: String): Boolean = items.containsKey(key)
    def mapSize(items: UtMap): Long = items.size().toLong
    private def mapItem(items: UtMap, key: String): Any = {
        if (!items.containsKey(key)) throw new java.util.NoSuchElementException(key)
        items.get(key)
    }
    def mapKeys(items: UtMap): Array[String] = {
        val keys = items.keySet().toArray(new Array[String](items.size()))
        java.util.Arrays.sort(keys, new java.util.Comparator[String] {
            def compare(a: String, b: String): Int = {
                var i = 0
                while (i < a.length && i < b.length) {
                    val x = a.codePointAt(i)
                    val y = b.codePointAt(i)
                    if (x != y) return x - y
                    i += Character.charCount(x)
                }
                a.length - b.length
            }
        })
        keys
    }

    def stackCreate(): UtSequence = new UtSequence()
    def stackPush(items: UtSequence, item: Any): Unit = items.addLast(item)
    def stackSize(items: UtSequence): Long = items.size().toLong
    def queueCreate(): UtSequence = new UtSequence()
    def queueEnqueue(items: UtSequence, item: Any): Unit = items.addLast(item)
    def queueSize(items: UtSequence): Long = items.size().toLong

    def mapGet(items: UtMap, key: String): Long =
        mapItem(items, key).asInstanceOf[Number].longValue()
    def mapGetText(items: UtMap, key: String): String =
        mapItem(items, key).asInstanceOf[String]
    def mapGetReal(items: UtMap, key: String): Double =
        mapItem(items, key).asInstanceOf[Double]
    def mapGetBoolean(items: UtMap, key: String): Boolean =
        mapItem(items, key).asInstanceOf[Boolean]

    def stackPeek(items: UtSequence): Long =
        items.getLast().asInstanceOf[Number].longValue()
    def stackPeekText(items: UtSequence): String =
        items.getLast().asInstanceOf[String]
    def stackPeekReal(items: UtSequence): Double =
        items.getLast().asInstanceOf[Double]
    def stackPeekBoolean(items: UtSequence): Boolean =
        items.getLast().asInstanceOf[Boolean]

    def stackPop(items: UtSequence): Long =
        items.removeLast().asInstanceOf[Number].longValue()
    def stackPopText(items: UtSequence): String =
        items.removeLast().asInstanceOf[String]
    def stackPopReal(items: UtSequence): Double =
        items.removeLast().asInstanceOf[Double]
    def stackPopBoolean(items: UtSequence): Boolean =
        items.removeLast().asInstanceOf[Boolean]

    def queuePeek(items: UtSequence): Long =
        items.getFirst().asInstanceOf[Number].longValue()
    def queuePeekText(items: UtSequence): String =
        items.getFirst().asInstanceOf[String]
    def queuePeekReal(items: UtSequence): Double =
        items.getFirst().asInstanceOf[Double]
    def queuePeekBoolean(items: UtSequence): Boolean =
        items.getFirst().asInstanceOf[Boolean]

    def queueDequeue(items: UtSequence): Long =
        items.removeFirst().asInstanceOf[Number].longValue()
    def queueDequeueText(items: UtSequence): String =
        items.removeFirst().asInstanceOf[String]
    def queueDequeueReal(items: UtSequence): Double =
        items.removeFirst().asInstanceOf[Double]
    def queueDequeueBoolean(items: UtSequence): Boolean =
        items.removeFirst().asInstanceOf[Boolean]

    def threadStart(worker: () => Long): UtThreadHandle = {
        val task = new UtThreadHandle(worker)
        new Thread(task).start()
        task
    }

    def threadJoin(handle: UtThreadHandle): Long = handle.get()

    private def byteCount(n: Long): Int = {
        require(n >= 0 && n <= Int.MaxValue)
        n.toInt
    }

    def tcpListen(host: String, port: Long): UtTcpListener =
        new UtTcpListener(new java.net.ServerSocket(byteCount(port), 50, java.net.InetAddress.getByName(host)))
    def tcpLocalPort(listener: UtTcpListener): Long = listener.socket.getLocalPort
    def tcpConnect(host: String, port: Long): UtTcpStream =
        new UtTcpStream(new java.net.Socket(host, byteCount(port)))
    def tcpAccept(listener: UtTcpListener): UtTcpStream = new UtTcpStream(listener.socket.accept())
    def tcpSend(stream: UtTcpStream, text: String): Unit =
        stream.socket.getOutputStream.write(text.getBytes("UTF-8"))

    def tcpReceive(stream: UtTcpStream, count: Long): String = {
        val bytes = new Array[Byte](byteCount(count))
        new java.io.DataInputStream(stream.socket.getInputStream).readFully(bytes)
        java.nio.charset.Charset.forName("UTF-8").newDecoder().decode(java.nio.ByteBuffer.wrap(bytes)).toString()
    }

    def tcpClose(stream: UtTcpStream): Unit = stream.socket.close()
    def tcpClose(listener: UtTcpListener): Unit = listener.socket.close()
}

final class UtThreadHandle(worker: () => Long)
    extends java.util.concurrent.FutureTask[Long](new java.util.concurrent.Callable[Long] {
        def call(): Long = worker()
    })
final class UtTcpListener(val socket: java.net.ServerSocket)
final class UtTcpStream(val socket: java.net.Socket)
