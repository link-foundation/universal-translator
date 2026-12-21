/* Print each command-line argument in order. */

class Program {
    static void Main() {
        string[] argumentsList = global::UniversalTranslator.CommonLibrary.CommandLine.ProcessArguments(false);
        foreach (string argument in argumentsList) {
            System.Console.WriteLine(argument);
        }
    }
}
