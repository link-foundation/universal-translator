public class PrivateCalls {
    public static void main(String[] args) {
        System.out.println(widen(6, 123L, 4));
        print(choose("café"));
        print(choose("else", -1));
        print(choose("ignore", 1));
    }

    private static long widen(int left, long ignored, int right) {
        right++;
        return left + right;
    }

    private static String choose(String first) {
        return choose(first, 0);
    }

    private static String choose(String first, int selector) {
        String result = first;
        if (selector > 0) {
            result = "🌍";
        }
        return result;
    }

    private static void print(String result) {
        System.out.println(result);
    }
}
