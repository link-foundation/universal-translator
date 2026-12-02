/* Reverse the scalar values in a text */

class Program {
    // Universal Translator Unicode scalar operation: ut_scalar_characters
    static string[] ut_scalar_characters(string text) {
        var result = new System.Collections.Generic.List<string>();
        for (int offset = 0; offset < text.Length;) {
            int width = char.IsHighSurrogate(text[offset]) ? 2 : 1;
            result.Add(text.Substring(offset, width));
            offset += width;
        }
        return result.ToArray();
    }

    static void Main() {
        string input = "a😀é";
        string reversed = "";
        string[] characters = ut_scalar_characters(input);
        foreach (string scalar in characters) {
            reversed = $"{scalar}{reversed}";
        }
        System.Console.WriteLine(reversed);
    }
}
