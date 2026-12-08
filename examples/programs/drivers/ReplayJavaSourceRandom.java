import java.io.FileOutputStream;
import java.io.IOException;
import java.lang.reflect.Field;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Modifier;
import java.util.Random;

/** Replays an exact draw sequence while running the original JVM entry point. */
public final class ReplayJavaSourceRandom extends Random {
    private final int bound;
    private final int[] values;
    private final FileOutputStream progress;
    private int used;

    private ReplayJavaSourceRandom(String bound, String csv, String path) throws IOException {
        this.bound = Integer.parseInt(bound);
        progress = new FileOutputStream(path);
        String[] parts = csv.split(",");
        values = new int[parts.length];
        for (int i = 0; i < parts.length; i++) {
            values[i] = Integer.parseInt(parts[i]);
        }
    }

    public synchronized int nextInt(int limit) {
        if (limit != bound) {
            record('B');
            throw new IllegalStateException("random draw bound differs from fixture");
        }
        if (used == values.length) {
            record('E');
            throw new IllegalStateException("random draw after fixture exhaustion");
        }
        record('+');
        return values[used++];
    }

    // FileOutputStream writes without buffering, including before System.exit.
    private void record(int event) {
        try {
            progress.write(event);
        } catch (IOException error) {
            throw new IllegalStateException("could not record replay progress: " + error);
        }
    }

    public static void main(String[] args) throws Throwable {
        Class program = Class.forName(args[3]);
        Object receiver = args[3].endsWith("$") ? program.getField("MODULE$").get(null) : null;
        run(program, receiver, args);
    }

    public static void run(Class program, String[] args) throws Throwable {
        run(program, null, args);
    }

    private static void run(Class program, Object receiver, String[] args) throws Throwable {
        ReplayJavaSourceRandom replay = new ReplayJavaSourceRandom(args[0], args[1], args[2]);
        Field[] fields = program.getDeclaredFields();
        for (int i = 0; i < fields.length; i++) {
            Field field = fields[i];
            if ((receiver != null || Modifier.isStatic(field.getModifiers()))
                    && field.getType() == Random.class
                    && field.getName().matches("ut_random_below[0-9]*_source")) {
                field.setAccessible(true);
                field.set(receiver, replay);
            }
        }
        String[] programArgs = new String[args.length - 4];
        System.arraycopy(args, 4, programArgs, 0, programArgs.length);
        try {
            program.getMethod("main", new Class[] { String[].class })
                .invoke(receiver, new Object[] { programArgs });
        } catch (InvocationTargetException error) {
            // Some Java 1.4 runtimes only print the outer exception.
            throw error.getTargetException();
        } finally {
            replay.progress.close();
        }
    }
}
