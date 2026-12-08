import java.util.Arrays;

/** Replays an exact draw sequence while running a compiled class in the JVM. */
public final class ReplayJvmRandom {
    public static void main(String[] args) throws ReflectiveOperationException {
        String program = args[0];
        int bound = Integer.parseInt(args[1]);
        int[] values = Arrays.stream(args[2].split(",")).mapToInt(Integer::parseInt).toArray();
        int[] used = {0};
        MachineHostIO.setRandomSource(limit -> {
            if (limit != bound) {
                throw new IllegalStateException("random draw bound differs from fixture");
            }
            if (used[0] == values.length) {
                throw new IllegalStateException("random draw after fixture exhaustion");
            }
            return values[used[0]++];
        });
        Class.forName(program)
            .getMethod("main", String[].class)
            .invoke(null, (Object) Arrays.copyOfRange(args, 3, args.length));
        if (used[0] != values.length) {
            throw new IllegalStateException("program stopped with unused random draws");
        }
    }
}
