// Compare texts in Unicode scalar order

class Main {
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

    public static void main(String[] args) {
        System.out.println(ut_scalar_compare("😀", ""));
        System.out.println(ut_scalar_compare("cat", "catalog"));
        System.out.println(ut_scalar_compare("café", "café"));
        System.out.println(ut_scalar_compare("é", "é"));
    }
}
