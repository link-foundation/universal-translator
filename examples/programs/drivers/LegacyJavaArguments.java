import java.lang.reflect.InvocationTargetException;

/** Reconstruct arguments that the Java 1.4 launcher cannot receive as UTF-8. */
public final class LegacyJavaArguments {
    public static void main(String[] encoded) throws Throwable {
        String[] args = new String[encoded.length - 1];
        for (int i = 0; i < args.length; i++) {
            String value = encoded[i + 1];
            char[] units = new char[value.length() / 4];
            for (int j = 0; j < units.length; j++) {
                int start = j * 4;
                units[j] = (char) Integer.parseInt(value.substring(start, start + 4), 16);
            }
            args[i] = new String(units);
        }
        try {
            Class.forName(encoded[0]).getMethod("main", new Class[] { String[].class })
                .invoke(null, new Object[] { args });
        } catch (InvocationTargetException error) {
            throw error.getTargetException();
        }
    }
}
