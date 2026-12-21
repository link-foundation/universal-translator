// Stream and file operations of the common library for Groovy.
final class CommonLibrary {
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
}
