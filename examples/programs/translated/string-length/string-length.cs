/* Count the scalar values in a text */

class Program {
    // Universal Translator Unicode scalar operation: ut_scalar_length
    static int ut_scalar_length(string text) {
        int length = 0;
        foreach (char unit in text) {
            if (!char.IsLowSurrogate(unit)) ++length;
        }
        return length;
    }

    static void Main() {
        string input = "a😀é";
        System.Console.WriteLine(ut_scalar_length(input));
        System.Console.WriteLine(ut_scalar_length(""));
    }
}
