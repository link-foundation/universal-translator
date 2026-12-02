// Reverse the scalar values in a text

class Main {
    // Universal Translator Unicode scalar operation: ut_scalar_characters
    static String[] ut_scalar_characters(String text) {
        return text.codePoints().mapToObj(value -> new String(Character.toChars(value))).toArray(String[]::new);
    }

    public static void main(String[] args) {
        String input = "a😀é";
        String reversed = "";
        for (String scalar : ut_scalar_characters(input)) {
            reversed = "" + scalar + reversed;
        }
        System.out.println(reversed);
    }
}
