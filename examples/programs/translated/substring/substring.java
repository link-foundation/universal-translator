// Extract a range by scalar position

class Main {
    // Universal Translator Unicode scalar operation: ut_scalar_slice
    static String ut_scalar_slice(String text, int start, int end) {
        int length = text.codePointCount(0, text.length());
        start = Math.max(0, start);
        end = Math.min(end, length);
        if (end <= start) return "";
        return text.substring(text.offsetByCodePoints(0, start), text.offsetByCodePoints(0, end));
    }

    public static void main(String[] args) {
        String input = "a😀éz";
        System.out.println(ut_scalar_slice(input, 1, 4));
        System.out.println(ut_scalar_slice(input, -2, 2));
        System.out.println(ut_scalar_slice(input, 4, 2));
    }
}
