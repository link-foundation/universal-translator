import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayDeque;
import java.util.TreeMap;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ThreadLocalRandom;
import java.util.function.IntUnaryOperator;

/** Host bindings for programs emitted as Jasmin JVM bytecode. */
public final class MachineHostIO {
    private static final ArrayList<String> texts = new ArrayList<>();
    private static final Map<String, Long> handles = new HashMap<>();
    private static String[] arguments = new String[0];
    private static IntUnaryOperator randomSource = limit ->
        ThreadLocalRandom.current().nextInt(limit);

    private MachineHostIO() {}

    public static void start(String[] args) {
        arguments = args;
    }

    static void setRandomSource(IntUnaryOperator source) {
        randomSource = source;
    }

    public static long random_below(long limit) {
        if (limit < 1 || limit > Integer.MAX_VALUE) {
            throw new IllegalArgumentException("Invalid JVM random draw bound");
        }
        return randomSource.applyAsInt((int) limit);
    }

    public static long text_value(String value) {
        Long handle = handles.get(value);
        if (handle == null) {
            handle = (long) texts.size();
            texts.add(value);
            handles.put(value, handle);
        }
        return handle;
    }

    private static String text(long handle) {
        return texts.get(Math.toIntExact(handle));
    }

    public static long join_text(long left, long right) {
        return text_value(text(left) + text(right));
    }

    public static long show_integer(long value) {
        return text_value(Long.toString(value));
    }

    public static long text_utf8_length(long handle) {
        return text(handle).getBytes(StandardCharsets.UTF_8).length;
    }

    public static long text_utf16_length(long handle) {
        return text(handle).length();
    }

    public static long text_scalar_length(long handle) {
        String input = text(handle);
        return input.codePointCount(0, input.length());
    }

    public static long[] text_scalar_characters(long handle) {
        return text(handle).codePoints()
            .mapToLong(scalar -> text_value(new String(Character.toChars(scalar))))
            .toArray();
    }

    public static long text_scalar_at(long handle, long index) {
        String input = text(handle);
        for (int offset = 0; index >= 0 && offset < input.length(); index--) {
            int next = offset + Character.charCount(input.codePointAt(offset));
            if (index == 0) return text_value(input.substring(offset, next));
            offset = next;
        }
        return text_value("");
    }

    public static long text_scalar_slice(long handle, long start, long end) {
        String input = text(handle);
        int size = input.codePointCount(0, input.length());
        start = Math.max(0, start);
        end = Math.min(end, size);
        if (end <= start) return text_value("");
        int first = input.offsetByCodePoints(0, (int) start);
        int last = input.offsetByCodePoints(first, (int) (end - start));
        return text_value(input.substring(first, last));
    }

    public static long text_scalar_compare(long left, long right) {
        String a = text(left);
        String b = text(right);
        int i = 0;
        int j = 0;
        while (i < a.length() && j < b.length()) {
            int x = a.codePointAt(i);
            int y = b.codePointAt(j);
            if (x != y) return Integer.compare(x, y);
            i += Character.charCount(x);
            j += Character.charCount(y);
        }
        return Boolean.compare(i < a.length(), j < b.length());
    }

    public static void print_text_value(long value) {
        System.out.print(text(value));
    }

    public static long read_byte() throws IOException {
        System.out.flush();
        return System.in.read();
    }

    public static long write_byte(long value) {
        System.out.write((int)value & 255);
        return 0;
    }

    // Decode only the requested scalar or line. A buffered character
    // reader could otherwise consume bytes needed by a later read_byte.
    public static long read_character() throws IOException {
        int lead = (int)read_byte();
        if (lead == -1) return text_value("");
        int width = lead < 128 ? 1 : lead < 224 ? 2 : lead < 240 ? 3 : 4;
        byte[] bytes = new byte[width];
        bytes[0] = (byte)lead;
        for (int i = 1; i < width; i++) {
            int next = System.in.read();
            if (next == -1) throw new IOException("Truncated UTF-8 character");
            bytes[i] = (byte)next;
        }
        return text_value(new String(bytes, StandardCharsets.UTF_8));
    }

    public static long read_line() throws IOException {
        System.out.flush();
        ByteArrayOutputStream line = new ByteArrayOutputStream();
        int next;
        while ((next = System.in.read()) != -1 && next != '\n') line.write(next);
        byte[] bytes = line.toByteArray();
        int length = bytes.length;
        if (next == '\n' && length > 0 && bytes[length - 1] == '\r') length--;
        return text_value(new String(bytes, 0, length, StandardCharsets.UTF_8));
    }

    public static long read_file(long path) throws IOException {
        return text_value(Files.readString(Path.of(text(path)), StandardCharsets.UTF_8));
    }

    public static long[] read_file_bytes(long path) throws IOException {
        byte[] bytes = Files.readAllBytes(Path.of(text(path)));
        long[] items = new long[bytes.length];
        for (int i = 0; i < bytes.length; i++) items[i] = Byte.toUnsignedInt(bytes[i]);
        return items;
    }

    public static long write_file_bytes(long path, long[] items) throws IOException {
        byte[] bytes = new byte[items.length];
        for (int i = 0; i < items.length; i++) {
            if (items[i] < 0 || items[i] > 255) {
                throw new IllegalArgumentException("File bytes must be integers from 0 to 255");
            }
            bytes[i] = (byte) items[i];
        }
        Files.write(Path.of(text(path)), bytes);
        return 0;
    }

    public static long[] read_file_lines(long path) throws IOException {
        String contents = text(read_file(path));
        if (contents.isEmpty()) return new long[0];
        String[] parts = contents.split("\n", -1);
        boolean terminated = contents.endsWith("\n");
        long[] lines = new long[parts.length - (terminated ? 1 : 0)];
        for (int index = 0; index < lines.length; index++) {
            String line = parts[index];
            if (index + 1 < parts.length && line.endsWith("\r")) {
                line = line.substring(0, line.length() - 1);
            }
            lines[index] = text_value(line);
        }
        return lines;
    }

    public static long write_file(long path, long contents) throws IOException {
        Files.writeString(Path.of(text(path)), text(contents), StandardCharsets.UTF_8);
        return 0;
    }

    public static long append_file(long path, long contents) {
        CommonLibrary.appendFile(text(path), text(contents));
        return 0;
    }

    public static long is_file(long path) { return CommonLibrary.isFile(text(path)) ? 1 : 0; }
    public static long is_directory(long path) { return CommonLibrary.isDirectory(text(path)) ? 1 : 0; }
    public static long is_symlink(long path) { return CommonLibrary.isSymlink(text(path)) ? 1 : 0; }
    public static long real_path(long path) { return text_value(CommonLibrary.realPath(text(path))); }
    public static long file_size(long path) { return CommonLibrary.fileSize(text(path)); }

    public static long[] list_directory(long path) {
        String[] names = CommonLibrary.listDirectory(text(path));
        long[] values = new long[names.length];
        for (int i = 0; i < names.length; i++) values[i] = text_value(names[i]);
        return values;
    }

    public static long try_truncate_file(long path, long size) {
        return CommonLibrary.tryTruncateFile(text(path), size) ? 1 : 0;
    }

    public static long make_directory(long path) {
        CommonLibrary.makeDirectory(text(path));
        return 0;
    }

    public static long remove_file(long path) {
        CommonLibrary.removeFile(text(path));
        return 0;
    }

    public static long remove_directory(long path) {
        CommonLibrary.removeDirectory(text(path));
        return 0;
    }

    public static long rename_path(long path, long destination) {
        CommonLibrary.renamePath(text(path), text(destination));
        return 0;
    }

    public static long[] process_arguments(long includeProgram) {
        int first = includeProgram == 0 ? 0 : 1;
        long[] values = new long[arguments.length + first];
        if (first == 1) values[0] = text_value("Program");
        for (int index = 0; index < arguments.length; index++) {
            values[index + first] = text_value(arguments[index]);
        }
        return values;
    }

    public static long show_boolean(long x) { return text_value(x == 0 ? "false" : "true"); }
    public static long absolute_integer(long x) { return Math.abs(x); }
    public static double power_integer_real_f64(long x, double y) { return Math.pow(x, y); }
    public static double power_real_f64(double x, double y) { return Math.pow(x, y); }
    public static double absolute_real_f64(double x) { return Math.abs(x); }

    private static final ArrayList<TreeMap<Long, Long>> maps = new ArrayList<>();
    private static final ArrayList<ArrayDeque<Long>> sequences = new ArrayList<>();

    private static TreeMap<Long, Long> map(long h) { return maps.get(Math.toIntExact(h)); }
    private static ArrayDeque<Long> sequence(long h) { return sequences.get(Math.toIntExact(h)); }

    public static long map_create() {
        maps.add(new TreeMap<>((a, b) -> (int)text_scalar_compare(a, b)));
        return maps.size() - 1;
    }

    public static long map_set(long h, long key, long item) {
        map(h).put(key, item);
        return 0;
    }

    public static long map_get(long h, long key) {
        Long item = map(h).get(key);
        if (item == null) throw new IllegalArgumentException("Map key is absent");
        return item;
    }

    public static long map_has(long h, long key) { return map(h).containsKey(key) ? 1 : 0; }
    public static long map_size(long h) { return map(h).size(); }
    public static long[] map_keys(long h) {
        return map(h).keySet().stream().mapToLong(Long::longValue).toArray();
    }

    private static long newSequence() {
        sequences.add(new ArrayDeque<>());
        return sequences.size() - 1;
    }

    public static long stack_create() { return newSequence(); }
    public static long stack_peek(long h) { return sequence(h).getFirst(); }
    public static long stack_pop(long h) { return sequence(h).removeFirst(); }
    public static long stack_size(long h) { return sequence(h).size(); }
    public static long stack_push(long h, long item) {
        sequence(h).addFirst(item);
        return 0;
    }

    public static long queue_create() { return newSequence(); }
    public static long queue_peek(long h) { return sequence(h).getFirst(); }
    public static long queue_dequeue(long h) { return sequence(h).removeFirst(); }
    public static long queue_size(long h) { return sequence(h).size(); }
    public static long queue_enqueue(long h, long item) {
        sequence(h).addLast(item);
        return 0;
    }

    public static long map_set_f64(long h, long key, double x) {
        return map_set(h, key, Double.doubleToRawLongBits(x));
    }
    public static double map_get_f64(long h, long key) { return Double.longBitsToDouble(map_get(h, key)); }
    public static long stack_push_f64(long h, double x) { return stack_push(h, Double.doubleToRawLongBits(x)); }
    public static double stack_pop_f64(long h) { return Double.longBitsToDouble(stack_pop(h)); }
    public static double stack_peek_f64(long h) { return Double.longBitsToDouble(stack_peek(h)); }
    public static long queue_enqueue_f64(long h, double x) { return queue_enqueue(h, Double.doubleToRawLongBits(x)); }
    public static double queue_dequeue_f64(long h) { return Double.longBitsToDouble(queue_dequeue(h)); }
    public static double queue_peek_f64(long h) { return Double.longBitsToDouble(queue_peek(h)); }

    private static final Map<Long, Object> sockets = new HashMap<>();
    private static long nextSocket;

    private static long registerSocket(Object socket) {
        sockets.put(++nextSocket, socket);
        return nextSocket;
    }

    public static long tcp_listen(long host, long port) {
        return registerSocket(CommonLibrary.tcpListen(text(host), Math.toIntExact(port)));
    }

    public static long tcp_local_port(long listener) {
        return CommonLibrary.tcpLocalPort((UtTcpListener) sockets.get(listener));
    }

    public static long tcp_connect(long host, long port) {
        return registerSocket(CommonLibrary.tcpConnect(text(host), Math.toIntExact(port)));
    }

    public static long tcp_accept(long listener) {
        return registerSocket(CommonLibrary.tcpAccept((UtTcpListener) sockets.get(listener)));
    }

    public static long tcp_send(long stream, long message) {
        CommonLibrary.tcpSend((UtTcpStream) sockets.get(stream), text(message));
        return 0;
    }

    public static long tcp_receive(long stream, long count) {
        return text_value(CommonLibrary.tcpReceive((UtTcpStream) sockets.get(stream), Math.toIntExact(count)));
    }

    public static long tcp_close(long handle) {
        Object socket = sockets.remove(handle);
        if (socket instanceof UtTcpListener) CommonLibrary.tcpClose((UtTcpListener) socket);
        else CommonLibrary.tcpClose((UtTcpStream) socket);
        return 0;
    }

    private static final Map<Long, UtThreadHandle> workers = new HashMap<>();
    private static long nextWorker;

    public static long thread_start(long tag) {
        UtWideWorker dispatch = () -> {
            try {
                return (long) Class.forName("Program").getMethod("ut_worker_dispatch", long.class)
                    .invoke(null, tag);
            } catch (ReflectiveOperationException e) {
                throw new IllegalStateException("Cannot dispatch worker", e);
            }
        };
        workers.put(++nextWorker, CommonLibrary.threadStart(dispatch));
        return nextWorker;
    }

    public static long thread_join(long handle) {
        UtThreadHandle worker = workers.remove(handle);
        if (worker == null) throw new IllegalArgumentException("Invalid worker handle");
        return CommonLibrary.threadJoinWide(worker);
    }
}
