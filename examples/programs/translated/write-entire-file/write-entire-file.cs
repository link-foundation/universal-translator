/* Copy the entire input file to a new file without changing its bytes. */

class Program {
    static void Main() {
        string contents = global::UniversalTranslator.CommonLibrary.FileText.ReadFile("input.txt");
        global::UniversalTranslator.CommonLibrary.FileText.WriteFile("output.txt", contents);
    }
}
