class Program {
    // Universal Translator UTF-16 operation: ut_utf16_length
    static int ut_utf16_length(string text) {
        return text.Length;
    }

    static void Main() {
        /* Find an absolute value and count the elements of an array and a string. */
        int signedValue = -4;
        int[] items = {1, 2, 3};
        string text = "a😀";
        System.Console.WriteLine(System.Math.Abs(signedValue));
        System.Console.WriteLine(items.Length);
        System.Console.WriteLine(ut_utf16_length(text));
    }
}
