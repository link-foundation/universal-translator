public class Main {
    // Universal Translator bounded random operation: ut_random_below2
    private static java.util.Random ut_random_below2_source = new java.util.Random();
    private static int ut_random_below2(int limit) {
        return ut_random_below2_source.nextInt(limit);
    }

    public static void main(String[] args) {
        while (true) {
            int chosen = ut_random_below2(20);
            System.out.println(chosen);
            if (chosen == 10) {
                break;
            }
            int second = ut_random_below2(20);
            System.out.println(second);
        }
    }
}
