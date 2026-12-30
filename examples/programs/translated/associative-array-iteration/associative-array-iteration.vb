Module Program
    Sub Main()
        Dim colors As Object = CommonLibrary.MapCreate()
        CommonLibrary.MapSet(colors, "red", 3)
        CommonLibrary.MapSet(colors, "blue", 2)
        CommonLibrary.MapSet(colors, "amber", 1)
        Dim keys As String() = CommonLibrary.MapKeys(colors)
        For index As Long = 0 To keys.Length - 1
            Dim key As String = keys(index)
            Console.WriteLine($"{key} {CommonLibrary.MapGet(colors, key)}")
        Next
    End Sub
End Module
