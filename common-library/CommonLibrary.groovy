// Stream and file operations of the common library for Groovy.
import java.nio.file.Files
import java.nio.file.StandardOpenOption

final class CommonLibrary {
    private static String[] launcherArguments
    private static String launcherScript

    static void setProcessArguments(Script script, String[] values) {
        launcherArguments = values.clone()
        launcherScript = script.getClass().getName()
    }

    static List<String> processArguments(boolean includeProgram) {
        List<String> result = includeProgram ? [launcherScript] : []
        result.addAll(launcherArguments.toList())
        return result
    }

    static List appendValue(List values, Object item) {
        List result = new ArrayList(values)
        result.add(item)
        return result
    }

    static void printLine(String text) { print(text + "\n") }

    static void writeText(String text) { print(text) }

    static void writeInteger(long integer) { print(integer) }

    static void endLine() { print("\n") }

    static String readCharacter() {
        int lead = System.in.read()
        if (lead == -1) return ""
        int width = lead < 128 ? 1 : lead < 224 ? 2 : lead < 240 ? 3 : 4
        byte[] bytes = new byte[width]
        bytes[0] = (byte) lead
        new DataInputStream(System.in).readFully(bytes, 1, width - 1)
        return new String(bytes, "UTF-8")
    }

    static String readLine() {
        def line = new ByteArrayOutputStream()
        while (true) {
            int c = System.in.read()
            if (c == -1) return line.toString("UTF-8")
            if (c == 10) {
                String text = line.toString("UTF-8")
                return text.endsWith("\r") ? text.substring(0, text.length() - 1) : text
            }
            line.write(c)
        }
    }

    static String readFile(String path) {
        return new String(new File(path).bytes, "UTF-8")
    }

    static List<String> readFileLines(String path) {
        def lines = readFile(path).split("\\r?\\n", -1).toList()
        if (lines.last() == "") lines.remove(lines.size() - 1)
        return lines
    }

    static void writeFile(String path, String contents) {
        new File(path).bytes = contents.getBytes("UTF-8")
    }

    static void appendFile(String path, String contents) {
        new File(path).append(contents.getBytes("UTF-8"))
    }

    static List<Long> readFileBytes(String path) {
        return new File(path).bytes.collect { it.longValue() & 255L }
    }

    static void writeFileBytes(String path, List<Long> values) {
        byte[] data = new byte[values.size()]
        for (int i = 0; i < data.length; i++) {
            if (values[i] < 0 || values[i] > 255) throw new IllegalArgumentException("not a byte")
            data[i] = values[i].byteValue()
        }
        new File(path).bytes = data
    }

    static boolean isFile(String path) { Files.isRegularFile(new File(path).toPath()) }
    static boolean isDirectory(String path) { Files.isDirectory(new File(path).toPath()) }
    static boolean isSymlink(String path) { Files.isSymbolicLink(new File(path).toPath()) }
    static String realPath(String path) { new File(path).toPath().toRealPath().toString() }
    static long fileSize(String path) { Files.size(new File(path).toPath()) }

    static List<String> listDirectory(String path) {
        String[] names = new File(path).list()
        if (names == null) throw new IOException(path)
        return names.toList().sort { String a, String b ->
            int i = 0
            while (i < a.length() && i < b.length()) {
                int x = a.codePointAt(i)
                int y = b.codePointAt(i)
                if (x != y) return x - y
                i += Character.charCount(x)
            }
            return a.length() - b.length()
        }
    }

    static void makeDirectory(String path) {
        if (!isDirectory(path)) Files.createDirectory(new File(path).toPath())
    }

    static void removeDirectory(String path) {
        if (!isDirectory(path) || isSymlink(path)) throw new IOException(path)
        Files.delete(new File(path).toPath())
    }

    static void removeFile(String path) {
        if (isDirectory(path) && !isSymlink(path)) throw new IOException(path)
        Files.delete(new File(path).toPath())
    }

    static void renamePath(String path, String destination) {
        Files.move(new File(path).toPath(), new File(destination).toPath())
    }

    static boolean tryTruncateFile(String path, long size) {
        if (size < 0 || !isFile(path)) return false
        try {
            def channel = Files.newByteChannel(new File(path).toPath(), StandardOpenOption.WRITE)
            try {
                if (size >= channel.size()) return false
                channel.truncate(size)
                return true
            } finally {
                channel.close()
            }
        } catch (IOException error) {
            return false
        }
    }

    static Map mapCreate() { return [:] }
    static void mapSet(Map map, String key, Object item) { map.put(key, item) }
    static boolean mapHas(Map map, String key) { return map.containsKey(key) }
    static Object mapGet(Map map, String key) {
        if (!mapHas(map, key)) throw new NoSuchElementException(key)
        return map.get(key)
    }
    static int mapSize(Map map) { return map.size() }
    static List<String> mapKeys(Map map) {
        def keys = new ArrayList<String>(map.keySet())
        return keys.sort { String a, String b ->
            int i = 0
            while (i < a.length() && i < b.length()) {
                int x = a.codePointAt(i)
                int y = b.codePointAt(i)
                if (x != y) return x - y
                i += Character.charCount(x)
            }
            return a.length() - b.length()
        }
    }

    static Deque stackCreate() { return new ArrayDeque() }
    static void stackPush(Deque stack, Object item) { stack.addLast(item) }
    static int stackSize(Deque stack) { return stack.size() }
    static Object stackPeek(Deque stack) { return stack.getLast() }
    static Object stackPop(Deque stack) { return stack.removeLast() }

    static Deque queueCreate() { return new ArrayDeque() }
    static void queueEnqueue(Deque queue, Object item) { queue.addLast(item) }
    static int queueSize(Deque queue) { return queue.size() }
    static Object queuePeek(Deque queue) { return queue.getFirst() }
    static Object queueDequeue(Deque queue) { return queue.removeFirst() }

    private static final class Worker extends Thread {
        final java.util.concurrent.FutureTask<Long> task
        Worker(Closure worker) {
            task = new java.util.concurrent.FutureTask<Long>(worker as java.util.concurrent.Callable)
        }
        void run() { task.run() }
    }

    static Thread threadStart(Closure worker) {
        def handle = new Worker(worker)
        handle.start()
        return handle
    }

    static long threadJoin(Thread handle) { return ((Worker) handle).task.get() }

    static ServerSocket tcpListen(String host, long port) {
        return new ServerSocket(Math.toIntExact(port), 50, InetAddress.getByName(host))
    }

    static long tcpLocalPort(ServerSocket listener) { return listener.localPort }
    static Socket tcpConnect(String host, long port) { return new Socket(host, Math.toIntExact(port)) }
    static Socket tcpAccept(ServerSocket listener) { return listener.accept() }

    static void tcpSend(Socket stream, String text) {
        stream.getOutputStream().write(text.getBytes('UTF-8'))
    }

    static String tcpReceive(Socket stream, long count) {
        byte[] bytes = new byte[Math.toIntExact(count)]
        new DataInputStream(stream.getInputStream()).readFully(bytes)
        return java.nio.charset.Charset.forName('UTF-8').newDecoder().decode(java.nio.ByteBuffer.wrap(bytes)).toString()
    }

    static void tcpClose(Socket stream) { stream.close() }
    static void tcpClose(ServerSocket listener) { listener.close() }
}
