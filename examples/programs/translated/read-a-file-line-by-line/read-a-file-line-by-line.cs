/* Print each line of a UTF-8 file. */

class Program {
    static void Main() {
        string[] lines = global::UniversalTranslator.CommonLibrary.FileText.ReadFileLines("input.txt");
        foreach (string line in lines) {
            System.Console.WriteLine(line);
        }
    }
}
