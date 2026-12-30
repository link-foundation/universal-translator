public class AppendNumbers {
    private static String list(int size) {
        String result = "";
        for (int i = 0; i < size; i++) {
            if (i > 0) {
                result = result + ", ";
            }
            result = result + (i - 1);
        }
        return result;
    }

    public static void main(String[] args) {
        System.out.println(list(4));
        System.out.println("min=" + list(1) + ", max=" + Integer.MAX_VALUE);
    }
}
