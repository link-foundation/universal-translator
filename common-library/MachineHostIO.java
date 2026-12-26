import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ThreadLocalRandom;
import java.util.function.IntUnaryOperator;

/** Host bindings for programs emitted as Jasmin JVM bytecode. */
public final class MachineHostIO {
    private static final ArrayList<String> texts = new ArrayList<>();
    private static final Map<String, Long> handles = new HashMap<>();
    private static final BufferedReader input = new BufferedReader(
        new InputStreamReader(System.in, StandardCharsets.UTF_8));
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

    public static long read_character() throws IOException {
        System.out.flush();
        int next = input.read();
        if (next == -1) return text_value("");
        char lead = (char) next;
        if (!Character.isHighSurrogate(lead)) return text_value(String.valueOf(lead));
        int low = input.read();
        if (low == -1 || !Character.isLowSurrogate((char) low)) {
            throw new IOException("Truncated surrogate pair");
        }
        return text_value(new String(new char[] {lead, (char) low}));
    }

    public static long read_line() throws IOException {
        System.out.flush();
        StringBuilder line = new StringBuilder();
        for (int next; (next = input.read()) != -1;) {
            if (next == '\n') {
                int length = line.length();
                if (length > 0 && line.charAt(length - 1) == '\r') {
                    line.setLength(length - 1);
                }
                break;
            }
            line.append((char) next);
        }
        return text_value(line.toString());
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

    public static long[] process_arguments(long includeProgram) {
        int first = includeProgram == 0 ? 0 : 1;
        long[] values = new long[arguments.length + first];
        if (first == 1) values[0] = text_value("Program");
        for (int index = 0; index < arguments.length; index++) {
            values[index + first] = text_value(arguments[index]);
        }
        return values;
    }
}
