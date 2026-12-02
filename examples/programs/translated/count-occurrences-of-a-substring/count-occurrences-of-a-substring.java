// Count non-overlapping occurrences of a substring

class Main {
    // Universal Translator Unicode scalar operation: ut_scalar_length
    static int ut_scalar_length(String text) {
        return text.codePointCount(0, text.length());
    }

    // Universal Translator Unicode scalar operation: ut_scalar_slice
    static String ut_scalar_slice(String text, int start, int end) {
        int length = text.codePointCount(0, text.length());
        start = Math.max(0, start);
        end = Math.min(end, length);
        if (end <= start) return "";
        return text.substring(text.offsetByCodePoints(0, start), text.offsetByCodePoints(0, end));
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

    static int occurrences(String haystack, String needle) {
        int width = ut_scalar_length(needle);
        if (width == 0) {
            return 0;
        }
        int count = 0;
        int index = 0;
        int size = ut_scalar_length(haystack);
        while (index + width <= size) {
            if (ut_scalar_compare(ut_scalar_slice(haystack, index, index + width), needle) == 0) {
                count += 1;
                index += width;
            } else {
                index += 1;
            }
        }
        return count;
    }

    public static void main(String[] args) {
        System.out.println(occurrences("😀a😀a😀", "😀a"));
        System.out.println(occurrences("aaaaa", "aa"));
        System.out.println(occurrences("😀", ""));
    }
}
