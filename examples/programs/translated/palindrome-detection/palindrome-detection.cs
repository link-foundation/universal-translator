/* Check if a text reads the same in both directions */

class Program {
    // Universal Translator Unicode scalar operation: ut_scalar_length
    static int ut_scalar_length(string text) {
        int length = 0;
        foreach (char unit in text) {
            if (!char.IsLowSurrogate(unit)) ++length;
        }
        return length;
    }

    // Universal Translator Unicode scalar operation: ut_scalar_at
    static string ut_scalar_at(string text, int index) {
        if (index < 0) return "";
        for (int offset = 0; offset < text.Length;) {
            int width = char.IsHighSurrogate(text[offset]) ? 2 : 1;
            if (index-- == 0) return text.Substring(offset, width);
            offset += width;
        }
        return "";
    }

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

    static string Palindrome(string input) {
        int size = ut_scalar_length(input);
        for (int index = 0; index < size; index++) {
            string first = ut_scalar_at(input, index);
            string last = ut_scalar_at(input, size - index - 1);
            if (ut_scalar_compare(first, last) != 0) {
                return "no";
            }
        }
        return "yes";
    }

    static void Main() {
        System.Console.WriteLine(Palindrome("😀a😀"));
        System.Console.WriteLine(Palindrome("😀ab"));
        System.Console.WriteLine(Palindrome(""));
    }
}
