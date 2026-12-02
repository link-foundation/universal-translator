/* Compare texts in Unicode scalar order */

class Program {
    // Universal Translator Unicode scalar operation: ut_scalar_compare
    static int ut_scalar_compare(string left, string right) {
        int a = 0, b = 0;
        while (a < left.Length && b < right.Length) {
            int order = char.ConvertToUtf32(left, a).CompareTo(char.ConvertToUtf32(right, b));
            if (order != 0) return order;
            a += char.IsHighSurrogate(left[a]) ? 2 : 1;
            b += char.IsHighSurrogate(right[b]) ? 2 : 1;
        }
        return (a < left.Length).CompareTo(b < right.Length);
    }

    static void Main() {
        System.Console.WriteLine(ut_scalar_compare("😀", ""));
        System.Console.WriteLine(ut_scalar_compare("cat", "catalog"));
        System.Console.WriteLine(ut_scalar_compare("café", "café"));
        System.Console.WriteLine(ut_scalar_compare("é", "é"));
    }
}
