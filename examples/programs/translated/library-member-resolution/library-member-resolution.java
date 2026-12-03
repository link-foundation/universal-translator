class Main {
    // Universal Translator UTF-16 operation: ut_utf16_length
    static int ut_utf16_length(String text) {
        return text.length();
    }

    public static void main(String[] args) {
        // Find an absolute value and count the elements of an array and a string.
        int signedValue = -4;
        int[] items = {1, 2, 3};
        String text = "a😀";
        System.out.println(Math.abs(signedValue));
        System.out.println(items.length);
        System.out.println(ut_utf16_length(text));
    }
}
