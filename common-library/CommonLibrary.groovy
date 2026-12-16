// Stream and file operations of the common library for Groovy.
final class CommonLibrary {
    static void printLine(String text) { print(text + "\n") }

    static void writeText(String text) { print(text) }

    static void writeInteger(long integer) { print(integer) }

    static void endLine() { print("\n") }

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
}
