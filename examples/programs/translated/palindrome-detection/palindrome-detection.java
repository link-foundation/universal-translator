// Check if a text reads the same in both directions

class Main {
    // Universal Translator Unicode scalar operation: ut_scalar_length
    static int ut_scalar_length(String text) {
        return text.codePointCount(0, text.length());
    }

    // Universal Translator Unicode scalar operation: ut_scalar_at
    static String ut_scalar_at(String text, int index) {
        if (index < 0 || index >= text.codePointCount(0, text.length())) return "";
        return new String(Character.toChars(text.codePointAt(text.offsetByCodePoints(0, index))));
    }

    // Universal Translator Unicode scalar operation: ut_scalar_compare
    static int ut_scalar_compare(String left, String right) {
        java.util.PrimitiveIterator.OfInt a = left.codePoints().iterator();
        java.util.PrimitiveIterator.OfInt b = right.codePoints().iterator();
        while (a.hasNext() && b.hasNext()) {
            int order = Integer.compare(a.nextInt(), b.nextInt());
            if (order != 0) return order;
        }
        return Boolean.compare(a.hasNext(), b.hasNext());
    }

    static String palindrome(String input) {
        int size = ut_scalar_length(input);
        for (int index = 0; index < size; index++) {
            String first = ut_scalar_at(input, index);
            String last = ut_scalar_at(input, size - index - 1);
            if (ut_scalar_compare(first, last) != 0) {
                return "no";
            }
        }
        return "yes";
    }

    public static void main(String[] args) {
        System.out.println(palindrome("😀a😀"));
        System.out.println(palindrome("😀ab"));
        System.out.println(palindrome(""));
    }
}
