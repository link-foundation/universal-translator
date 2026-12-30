class Program {
    static void Main() {
        var colors = CommonLibrary.MapCreate();
        CommonLibrary.MapSet(colors, "red", 3);
        CommonLibrary.MapSet(colors, "blue", 2);
        CommonLibrary.MapSet(colors, "amber", 1);
        string[] keys = CommonLibrary.MapKeys(colors);
        foreach (string key in keys) {
            System.Console.WriteLine($"{key} {CommonLibrary.MapGet(colors, key)}");
        }
    }
}
