class Main {
    // Repeat a text a given number of times
    static String repeat(String text, int count) {
        String result = "";
        for (int index = 0; index < count; index++) {
            result = "" + result + text;
        }
        return result;
    }

    public static void main(String[] args) {
        System.out.println(repeat("ha", 5));
        System.out.println(repeat("*", 3));
    }
}
