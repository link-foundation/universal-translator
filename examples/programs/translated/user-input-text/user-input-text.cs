/* Read and print one line supplied on standard input. */

class Program {
    static void Main() {
        string line = global::UniversalTranslator.CommonLibrary.StandardInput.ReadLine();
        System.Console.WriteLine(line);
    }
}
