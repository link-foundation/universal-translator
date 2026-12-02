/* Reverse the scalar values in a text */

class Program {
    // Universal Translator Unicode scalar operation: ut_scalar_characters
    static System.Collections.Generic.IEnumerable<string> ut_scalar_characters(string text) {
        for (int offset = 0; offset < text.Length;) {
            int width = char.IsHighSurrogate(text[offset]) ? 2 : 1;
            yield return text.Substring(offset, width);
            offset += width;
        }
    }

    static void Main() {
        string input = "a😀é";
        string reversed = "";
        foreach (string scalar in ut_scalar_characters(input)) {
            reversed = $"{scalar}{reversed}";
        }
        System.Console.WriteLine(reversed);
    }
}
