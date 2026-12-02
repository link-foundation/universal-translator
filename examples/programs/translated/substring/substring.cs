/* Extract a range by scalar position */

class Program {
    // Universal Translator Unicode scalar operation: ut_scalar_slice
    static string ut_scalar_slice(string text, int start, int end) {
        start = System.Math.Max(0, start);
        if (end <= start) return "";
        int first = text.Length, last = text.Length;
        for (int offset = 0, index = 0; offset < text.Length; ++index) {
            if (index == start) first = offset;
            if (index == end) {
                last = offset;
                break;
            }
            offset += char.IsHighSurrogate(text[offset]) ? 2 : 1;
        }
        return text.Substring(first, last - first);
    }

    static void Main() {
        string input = "a😀éz";
        System.Console.WriteLine(ut_scalar_slice(input, 1, 4));
        System.Console.WriteLine(ut_scalar_slice(input, -2, 2));
        System.Console.WriteLine(ut_scalar_slice(input, 4, 2));
    }
}
