class Program {
    /* Repeat a text a given number of times */
    static string Repeat(string text, int count) {
        string result = "";
        for (int index = 0; index < count; index++) {
            result = $"{result}{text}";
        }
        return result;
    }

    static void Main() {
        System.Console.WriteLine(Repeat("ha", 5));
        System.Console.WriteLine(Repeat("*", 3));
    }
}
