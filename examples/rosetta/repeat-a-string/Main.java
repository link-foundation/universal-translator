public class Main {
    private static String repeat(String text, int count) {
        StringBuilder result = new StringBuilder();
        while (count-- > 0) {
            result.append(text);
        }
        return result.toString();
    }

    public static void main(String[] args) {
        System.out.println(repeat("ha", 5));
        System.out.println(repeat("*", 3));
    }
}
