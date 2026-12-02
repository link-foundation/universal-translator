/* Count non-overlapping occurrences of a substring */

class Program {
    // Universal Translator Unicode scalar operation: ut_scalar_length
    static int ut_scalar_length(string text) {
        int length = 0;
        foreach (char unit in text) {
            if (!char.IsLowSurrogate(unit)) ++length;
        }
        return length;
    }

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

    static int Occurrences(string haystack, string needle) {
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

    static void Main() {
        System.Console.WriteLine(Occurrences("😀a😀a😀", "😀a"));
        System.Console.WriteLine(Occurrences("aaaaa", "aa"));
        System.Console.WriteLine(Occurrences("😀", ""));
    }
}
