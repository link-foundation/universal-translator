import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.RandomAccessFile;

// Standard-output and binary file operations of the common library for Java.
final class CommonLibrary {
    private CommonLibrary() {}

    private static String[] arguments;

    static void setProcessArguments(String[] values) {
        arguments = (String[]) values.clone();
    }

    static String[] processArguments(boolean includeProgram) {
        int offset = includeProgram ? 1 : 0;
        String[] result = new String[arguments.length + offset];
        if (includeProgram) result[0] = "Main";
        System.arraycopy(arguments, 0, result, offset, arguments.length);
        return result;
    }

    static int[] appendValue(int[] values, int item) {
        int[] result = new int[values.length + 1];
        System.arraycopy(values, 0, result, 0, values.length);
        result[values.length] = item;
        return result;
    }

    static long[] appendValue(long[] values, long item) {
        long[] result = new long[values.length + 1];
        System.arraycopy(values, 0, result, 0, values.length);
        result[values.length] = item;
        return result;
    }

    static double[] appendValue(double[] values, double item) {
        double[] result = new double[values.length + 1];
        System.arraycopy(values, 0, result, 0, values.length);
        result[values.length] = item;
        return result;
    }

    static String[] appendValue(String[] values, String item) {
        String[] result = new String[values.length + 1];
        System.arraycopy(values, 0, result, 0, values.length);
        result[values.length] = item;
        return result;
    }

    static void printLine(String text) {
        System.out.print(text + "\n");
    }

    static void writeText(String text) {
        System.out.print(text);
    }

    static void writeInteger(long integer) {
        System.out.print(integer);
    }

    static void endLine() {
        System.out.print("\n");
    }

    static String readCharacter() {
        try {
            int lead = System.in.read();
            if (lead == -1) return "";
            int width = lead < 128 ? 1 : lead < 224 ? 2 : lead < 240 ? 3 : 4;
            byte[] data = new byte[width];
            data[0] = (byte) lead;
            for (int i = 1; i < width; ++i) {
                int next = System.in.read();
                if (next == -1) throw new IOException("Truncated UTF-8 character");
                data[i] = (byte) next;
            }
            return new String(data, "UTF-8");
        } catch (IOException error) {
            throw new RuntimeException(error);
        }
    }

    static String readLine() {
        ByteArrayOutputStream line = new ByteArrayOutputStream();
        try {
            int value;
            while ((value = System.in.read()) != -1 && value != '\n') {
                line.write(value);
            }
            String text = line.toString("UTF-8");
            if (value == '\n' && text.endsWith("\r")) {
                return text.substring(0, text.length() - 1);
            }
            return text;
        } catch (IOException error) {
            throw new RuntimeException(error);
        }
    }

    private static byte[] fileContents(String path) {
        ByteArrayOutputStream contents = new ByteArrayOutputStream();
        try {
            FileInputStream input = new FileInputStream(path);
            try {
                byte[] buffer = new byte[8192];
                int count;
                while ((count = input.read(buffer)) != -1) {
                    contents.write(buffer, 0, count);
                }
            } finally {
                input.close();
            }
        } catch (IOException error) {
            throw new RuntimeException(error);
        }

        return contents.toByteArray();
    }

    static String readFile(String path) {
        try {
            return new String(fileContents(path), "UTF-8");
        } catch (java.io.UnsupportedEncodingException error) {
            throw new RuntimeException(error);
        }
    }

    static String[] readFileLines(String path) {
        String[] lines = readFile(path).split("\\r?\\n", -1);
        if (!lines[lines.length - 1].equals("")) return lines;
        String[] result = new String[lines.length - 1];
        System.arraycopy(lines, 0, result, 0, result.length);
        return result;
    }

    static int[] readFileBytes(String path) {
        byte[] bytes = fileContents(path);
        int[] values = new int[bytes.length];
        for (int index = 0; index < bytes.length; index++) {
            values[index] = bytes[index] & 255;
        }
        return values;
    }

    static long[] readWideFileBytes(String path) {
        byte[] bytes = fileContents(path);
        long[] values = new long[bytes.length];
        for (int index = 0; index < bytes.length; index++) {
            values[index] = bytes[index] & 255;
        }
        return values;
    }

    static void writeFile(String path, String text) {
        writeTextFile(path, text, false);
    }

    static void appendFile(String path, String text) {
        writeTextFile(path, text, true);
    }

    private static void writeTextFile(String path, String text, boolean append) {
        try {
            writeContents(path, text.getBytes("UTF-8"), append);
        } catch (java.io.UnsupportedEncodingException error) {
            throw new RuntimeException(error);
        }
    }

    static void writeFileBytes(String path, int[] values) {
        byte[] bytes = new byte[values.length];
        for (int index = 0; index < values.length; index++) {
            int value = values[index];
            if (value < 0 || value > 255) {
                throw new IllegalArgumentException("File byte values must be integers from 0 to 255");
            }
            bytes[index] = (byte) value;
        }

        writeContents(path, bytes, false);
    }

    static void writeFileBytes(String path, long[] values) {
        byte[] bytes = new byte[values.length];
        for (int index = 0; index < values.length; index++) {
            long value = values[index];
            if (value < 0 || value > 255) {
                throw new IllegalArgumentException("File byte values must be integers from 0 to 255");
            }
            bytes[index] = (byte) value;
        }

        writeContents(path, bytes, false);
    }

    private static void writeContents(String path, byte[] bytes, boolean append) {
        try {
            FileOutputStream output = new FileOutputStream(path, append);
            try {
                output.write(bytes);
            } finally {
                output.close();
            }
        } catch (IOException error) {
            throw new RuntimeException(error);
        }
    }

    static boolean isFile(String path) {
        return new File(path).isFile();
    }

    static boolean isDirectory(String path) {
        return new File(path).isDirectory();
    }

    static boolean isSymlink(String path) {
        // Keep this source compilable by the Java 1.4 runner. NIO.2 also
        // recognizes dangling links, which getCanonicalPath cannot detect.
        File file = new File(path);
        try {
            Class pathType = Class.forName("java.nio.file.Path");
            Object value = File.class.getMethod("toPath", new Class[0]).invoke(file, new Object[0]);
            Object result = Class.forName("java.nio.file.Files")
                .getMethod("isSymbolicLink", new Class[] {pathType})
                .invoke(null, new Object[] {value});
            return ((Boolean) result).booleanValue();
        } catch (ClassNotFoundException legacy) {
            return legacyIsSymlink(file);
        } catch (Exception error) {
            throw new RuntimeException(error);
        }
    }

    private static boolean legacyIsSymlink(File file) {
        // POSIX test on Java releases before 7. Pass the absolute path
        // as a separate argument, without a shell.
        try {
            Process test = Runtime.getRuntime().exec(
                new String[] {"/usr/bin/test", "-L", file.getAbsolutePath()});
            int status = test.waitFor();
            if (status > 1) throw new IOException("Cannot check " + file);
            return status == 0;
        } catch (InterruptedException error) {
            Thread.currentThread().interrupt();
            throw new RuntimeException(error);
        } catch (IOException error) {
            throw new RuntimeException(error);
        }
    }

    private static String[] kaffeDirectory(File directory) throws IOException {
        // Kaffe 1.1.8 returns an empty File.list() for the entire directory
        // if any entry contains a four-byte UTF-8 character. Read raw names
        // with GNU find, without a shell. Only the starting path may be followed.
        Process find = Runtime.getRuntime().exec(new String[] {
            "/usr/bin/find", "-H", directory.getAbsolutePath(), "-mindepth", "1",
            "-maxdepth", "1", "-printf", "%f\\0"
        });
        java.io.InputStream input = find.getInputStream();
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        try {
            byte[] buffer = new byte[4096];
            int count;
            while ((count = input.read(buffer)) != -1) {
                bytes.write(buffer, 0, count);
            }
            if (find.waitFor() != 0) throw new IOException("Cannot list " + directory);
        } catch (InterruptedException error) {
            Thread.currentThread().interrupt();
            throw new RuntimeException(error);
        } finally {
            input.close();
            find.destroy();
        }
        java.util.StringTokenizer entries = new java.util.StringTokenizer(bytes.toString("UTF-8"), "\0");
        String[] names = new String[entries.countTokens()];
        for (int i = 0; i < names.length; i++) names[i] = entries.nextToken();
        return names;
    }

    static String[] listDirectory(String path) {
        File directory = new File(path);
        String[] names = directory.list();
        if (names == null) throw new IllegalArgumentException("Cannot list " + path);
        // Natural String order is UTF-16. Sort unsigned UTF-8 bytes instead.
        try {
            if (names.length == 0 && "Kaffe".equals(System.getProperty("java.vm.name"))) {
                names = kaffeDirectory(directory);
            }
            for (int i = 0; i < names.length; i++) {
                names[i] = new String(names[i].getBytes("UTF-8"), "ISO-8859-1");
            }
            java.util.Arrays.sort(names);
            for (int i = 0; i < names.length; i++) {
                names[i] = new String(names[i].getBytes("ISO-8859-1"), "UTF-8");
            }
            return names;
        } catch (IOException error) {
            throw new RuntimeException(error);
        }
    }

    static String realPath(String path) {
        File file = new File(path);
        if (!file.exists()) throw new IllegalArgumentException("Cannot resolve " + path);
        try {
            return file.getCanonicalPath();
        } catch (IOException error) {
            throw new RuntimeException(error);
        }
    }

    static long fileSize(String path) {
        File file = new File(path);
        if (!file.exists()) throw new IllegalArgumentException("Cannot stat " + path);
        return file.length();
    }

    static void makeDirectory(String path) {
        File file = new File(path);
        if (!file.mkdir() && !file.isDirectory()) throw new IllegalArgumentException(path);
    }

    static void removeFile(String path) {
        File file = new File(path);
        if ((file.isDirectory() && !isSymlink(path)) || !file.delete()) {
            throw new IllegalArgumentException(path);
        }
    }

    static void removeDirectory(String path) {
        File file = new File(path);
        if (!file.isDirectory() || isSymlink(path) || !file.delete()) {
            throw new IllegalArgumentException(path);
        }
    }

    static void renamePath(String path, String destination) {
        if (!new File(path).renameTo(new File(destination))) throw new IllegalArgumentException(path);
    }

    static boolean tryTruncateFile(String path, long size) {
        // RandomAccessFile in rw mode would create a missing entry.
        if (size < 0 || !isFile(path)) return false;
        try {
            RandomAccessFile file = new RandomAccessFile(path, "rw");
            try {
                if (size >= file.length()) return false;
                file.setLength(size);
                return true;
            } finally {
                file.close();
            }
        } catch (IOException error) {
            return false;
        }
    }

    // Java 1.4 has neither generics nor autoboxing. Keep the untyped handles
    // here and expose a scalar return type at each read site.
    static Object mapCreate() { return new java.util.HashMap(); }
    static void mapSet(Object map, String key, Object value) {
        ((java.util.Map) map).put(key, value);
    }
    static boolean mapHas(Object map, String key) {
        return ((java.util.Map) map).containsKey(key);
    }
    private static Object mapItem(Object map, String key) {
        if (!mapHas(map, key)) throw new java.util.NoSuchElementException(key);
        return ((java.util.Map) map).get(key);
    }
    static int mapSize(Object map) { return ((java.util.Map) map).size(); }

    // Move the surrogate block above BMP characters for scalar ordering.
    private static int rank(char c) {
        if (c < 0xd800) return c;
        return c < 0xe000 ? c + 0x2000 : c - 0x800;
    }
    static String[] mapKeys(Object map) {
        String[] keys = (String[]) ((java.util.Map) map).keySet().toArray(new String[mapSize(map)]);
        java.util.Arrays.sort(keys, new java.util.Comparator() {
            public int compare(Object left, Object right) {
                String a = (String) left;
                String b = (String) right;
                for (int i = 0; i < Math.min(a.length(), b.length()); i++) {
                    int difference = rank(a.charAt(i)) - rank(b.charAt(i));
                    if (difference != 0) return difference;
                }
                return a.length() - b.length();
            }
        });
        return keys;
    }

    static Object stackCreate() { return new java.util.LinkedList(); }
    static void stackPush(Object stack, Object value) { ((java.util.LinkedList) stack).addLast(value); }
    static int stackSize(Object stack) { return ((java.util.LinkedList) stack).size(); }
    static Object queueCreate() { return new java.util.LinkedList(); }
    static void queueEnqueue(Object queue, Object value) { ((java.util.LinkedList) queue).addLast(value); }
    static int queueSize(Object queue) { return ((java.util.LinkedList) queue).size(); }

    static void mapSet(Object items, String key, int value) {
        mapSet(items, key, Integer.valueOf(String.valueOf(value)));
    }
    static void mapSet(Object items, String key, long value) {
        mapSet(items, key, Long.valueOf(String.valueOf(value)));
    }
    static void mapSet(Object items, String key, double value) {
        mapSet(items, key, Double.valueOf(String.valueOf(value)));
    }
    static void mapSet(Object items, String key, boolean value) {
        mapSet(items, key, Boolean.valueOf(value));
    }

    static void stackPush(Object items, int value) {
        stackPush(items, Integer.valueOf(String.valueOf(value)));
    }
    static void stackPush(Object items, long value) {
        stackPush(items, Long.valueOf(String.valueOf(value)));
    }
    static void stackPush(Object items, double value) {
        stackPush(items, Double.valueOf(String.valueOf(value)));
    }
    static void stackPush(Object items, boolean value) {
        stackPush(items, Boolean.valueOf(value));
    }

    static void queueEnqueue(Object items, int value) {
        queueEnqueue(items, Integer.valueOf(String.valueOf(value)));
    }
    static void queueEnqueue(Object items, long value) {
        queueEnqueue(items, Long.valueOf(String.valueOf(value)));
    }
    static void queueEnqueue(Object items, double value) {
        queueEnqueue(items, Double.valueOf(String.valueOf(value)));
    }
    static void queueEnqueue(Object items, boolean value) {
        queueEnqueue(items, Boolean.valueOf(value));
    }

    static int mapGet(Object items, String key) {
        return ((Integer) mapItem(items, key)).intValue();
    }
    static long mapGetWide(Object items, String key) {
        return ((Number) mapItem(items, key)).longValue();
    }
    static String mapGetText(Object items, String key) {
        return ((String) mapItem(items, key));
    }
    static boolean mapGetBoolean(Object items, String key) {
        return ((Boolean) mapItem(items, key)).booleanValue();
    }
    static double mapGetReal(Object items, String key) {
        return ((Double) mapItem(items, key)).doubleValue();
    }

    static int stackPop(Object items) {
        return ((Integer) ((java.util.LinkedList) items).removeLast()).intValue();
    }
    static long stackPopWide(Object items) {
        return ((Number) ((java.util.LinkedList) items).removeLast()).longValue();
    }
    static String stackPopText(Object items) {
        return ((String) ((java.util.LinkedList) items).removeLast());
    }
    static boolean stackPopBoolean(Object items) {
        return ((Boolean) ((java.util.LinkedList) items).removeLast()).booleanValue();
    }
    static double stackPopReal(Object items) {
        return ((Double) ((java.util.LinkedList) items).removeLast()).doubleValue();
    }

    static int stackPeek(Object items) {
        return ((Integer) ((java.util.LinkedList) items).getLast()).intValue();
    }
    static long stackPeekWide(Object items) {
        return ((Number) ((java.util.LinkedList) items).getLast()).longValue();
    }
    static String stackPeekText(Object items) {
        return ((String) ((java.util.LinkedList) items).getLast());
    }
    static boolean stackPeekBoolean(Object items) {
        return ((Boolean) ((java.util.LinkedList) items).getLast()).booleanValue();
    }
    static double stackPeekReal(Object items) {
        return ((Double) ((java.util.LinkedList) items).getLast()).doubleValue();
    }

    static int queueDequeue(Object items) {
        return ((Integer) ((java.util.LinkedList) items).removeFirst()).intValue();
    }
    static long queueDequeueWide(Object items) {
        return ((Number) ((java.util.LinkedList) items).removeFirst()).longValue();
    }
    static String queueDequeueText(Object items) {
        return ((String) ((java.util.LinkedList) items).removeFirst());
    }
    static boolean queueDequeueBoolean(Object items) {
        return ((Boolean) ((java.util.LinkedList) items).removeFirst()).booleanValue();
    }
    static double queueDequeueReal(Object items) {
        return ((Double) ((java.util.LinkedList) items).removeFirst()).doubleValue();
    }

    static int queuePeek(Object items) {
        return ((Integer) ((java.util.LinkedList) items).getFirst()).intValue();
    }
    static long queuePeekWide(Object items) {
        return ((Number) ((java.util.LinkedList) items).getFirst()).longValue();
    }
    static String queuePeekText(Object items) {
        return ((String) ((java.util.LinkedList) items).getFirst());
    }
    static boolean queuePeekBoolean(Object items) {
        return ((Boolean) ((java.util.LinkedList) items).getFirst()).booleanValue();
    }
    static double queuePeekReal(Object items) {
        return ((Double) ((java.util.LinkedList) items).getFirst()).doubleValue();
    }

    static UtThreadHandle threadStart(final UtWorker function) {
        return new UtThreadHandle(new UtWideWorker() {
            public long invoke() { return function.invoke(); }
        });
    }

    static UtThreadHandle threadStart(UtWideWorker function) {
        return new UtThreadHandle(function);
    }

    static long threadJoinWide(UtThreadHandle worker) {
        try { worker.join(); }
        catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new RuntimeException(e);
        }
        if (worker.failure != null) throw new RuntimeException(worker.failure);
        return worker.result;
    }

    static int threadJoin(UtThreadHandle worker) {
        long result = threadJoinWide(worker);
        if ((int) result != result) throw new ArithmeticException("worker result exceeds int");
        return (int) result;
    }

    static UtTcpListener tcpListen(String host, int port) {
        try { return new UtTcpListener(new java.net.ServerSocket(port, 50, java.net.InetAddress.getByName(host))); }
        catch (IOException e) { throw new RuntimeException(e); }
    }

    static int tcpLocalPort(UtTcpListener listener) { return listener.socket.getLocalPort(); }

    static UtTcpStream tcpConnect(String host, int port) {
        try { return new UtTcpStream(new java.net.Socket(host, port)); }
        catch (IOException e) { throw new RuntimeException(e); }
    }

    static UtTcpStream tcpAccept(UtTcpListener listener) {
        try { return new UtTcpStream(listener.socket.accept()); }
        catch (IOException e) { throw new RuntimeException(e); }
    }

    static void tcpSend(UtTcpStream stream, String text) {
        try { stream.socket.getOutputStream().write(text.getBytes("UTF-8")); }
        catch (IOException e) { throw new RuntimeException(e); }
    }

    static String tcpReceive(UtTcpStream stream, int count) {
        byte[] bytes = new byte[count];
        try {
            new java.io.DataInputStream(stream.socket.getInputStream()).readFully(bytes);
            return java.nio.charset.Charset.forName("UTF-8").newDecoder()
                .decode(java.nio.ByteBuffer.wrap(bytes)).toString();
        } catch (IOException e) { throw new RuntimeException(e); }
    }

    static void tcpClose(UtTcpStream stream) {
        try { stream.socket.close(); }
        catch (IOException e) { throw new RuntimeException(e); }
    }

    static void tcpClose(UtTcpListener listener) {
        try { listener.socket.close(); }
        catch (IOException e) { throw new RuntimeException(e); }
    }
}

interface UtWorker { int invoke(); }
interface UtWideWorker { long invoke(); }

final class UtThreadHandle extends Thread {
    private final UtWideWorker worker;
    long result;
    Throwable failure;

    UtThreadHandle(UtWideWorker function) {
        worker = function;
        start();
    }

    public void run() {
        try { result = worker.invoke(); }
        catch (Throwable error) { failure = error; }
    }
}

final class UtTcpListener {
    final java.net.ServerSocket socket;
    UtTcpListener(java.net.ServerSocket value) { socket = value; }
}

final class UtTcpStream {
    final java.net.Socket socket;
    UtTcpStream(java.net.Socket value) { socket = value; }
}
