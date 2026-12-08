import java.io.FileOutputStream;
import java.io.IOException;
import java.lang.reflect.Field;
import java.lang.reflect.Modifier;
import java.util.Random;

/** Replays an exact draw sequence while running the original Java entry point. */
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

    public static void main(String[] args) throws Exception {
        ReplayJavaSourceRandom replay = new ReplayJavaSourceRandom(args[0], args[1], args[2]);
        Field[] fields = Main.class.getDeclaredFields();
        for (int i = 0; i < fields.length; i++) {
            Field field = fields[i];
            if (Modifier.isStatic(field.getModifiers())
                    && field.getType() == Random.class
                    && field.getName().matches("ut_random_below[0-9]*_source")) {
                field.setAccessible(true);
                field.set(null, replay);
            }
        }
        String[] programArgs = new String[args.length - 3];
        System.arraycopy(args, 3, programArgs, 0, programArgs.length);
        try {
            Main.main(programArgs);
        } finally {
            replay.progress.close();
        }
    }
}
