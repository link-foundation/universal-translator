class Program {
    static void Main() {
        var colors = CommonLibrary.MapCreate();
        CommonLibrary.MapSet(colors, "blue", 2);
        CommonLibrary.MapSet(colors, "red", 1);
        CommonLibrary.MapSet(colors, "blue", 3);
        System.Console.WriteLine(CommonLibrary.MapSize(colors));
        System.Console.WriteLine(CommonLibrary.MapGet(colors, "blue"));
    }
}
