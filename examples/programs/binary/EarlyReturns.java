public class EarlyReturns {
    private static void describe(int value) {
        if (value == 0) {
            System.out.println("zero");
            return;
        }
        System.out.println("nonzero");
    }

    private static int sign(int value) {
        if (value < 0) {
            return -1;
        }
        if (value == 0) {
            return 0;
        }
        return 1;
    }

    private static long wide(int value) {
        if (value < 0) {
            return -64L;
        }
        return 1L;
    }

    private static String label(int value) {
        if (value > 0) {
            return "positive";
        }
        return "zero or negative";
    }

    public static void main(String[] args) {
        describe(0);
        describe(2);
        System.out.println(sign(-2));
        System.out.println(sign(0));
        System.out.println(sign(2));
        System.out.println(wide(-2));
        System.out.println(wide(2));
        System.out.println(label(2));
        System.out.println(label(0));
    }
}
