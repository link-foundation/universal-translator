import java.io.ByteArrayOutputStream;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;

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
}
