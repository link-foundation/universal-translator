import java.io.ByteArrayOutputStream;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;

// Standard-output and binary file operations of the common library for Java.
final class CommonLibrary {
    private CommonLibrary() {}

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

    static int[] readFileBytes(String path) {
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

        byte[] bytes = contents.toByteArray();
        int[] values = new int[bytes.length];
        for (int index = 0; index < bytes.length; index++) {
            values[index] = bytes[index] & 255;
        }
        return values;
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

        try {
            FileOutputStream output = new FileOutputStream(path);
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
