// Reverse the scalar values in a text

class Main {
    // Universal Translator Unicode scalar operation: ut_scalar_characters
    static String[] ut_scalar_characters(String text) {
        return text.codePoints().mapToObj(value -> new String(Character.toChars(value))).toArray(String[]::new);
    }

    public static void main(String[] args) {
        String input = "a😀é";
        String reversed = "";
        String[] characters = ut_scalar_characters(input);
        for (String scalar : characters) {
            reversed = "" + scalar + reversed;
        }
        System.out.println(reversed);
    }
}
