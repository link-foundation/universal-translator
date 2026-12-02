// Count the scalar values in a text

class Main {
    // Universal Translator Unicode scalar operation: ut_scalar_length
    static int ut_scalar_length(String text) {
        return text.codePointCount(0, text.length());
    }

    public static void main(String[] args) {
        String input = "a😀é";
        System.out.println(ut_scalar_length(input));
        System.out.println(ut_scalar_length(""));
    }
}
