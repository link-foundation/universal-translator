Module Program
    Sub Main()
        Dim colors As Object = CommonLibrary.MapCreate()
        CommonLibrary.MapSet(colors, "blue", 2)
        CommonLibrary.MapSet(colors, "red", 1)
        CommonLibrary.MapSet(colors, "blue", 3)
        Console.WriteLine(CommonLibrary.MapSize(colors))
        Console.WriteLine(CommonLibrary.MapGet(colors, "blue"))
    End Sub
End Module
