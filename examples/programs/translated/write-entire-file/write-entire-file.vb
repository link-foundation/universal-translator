' Copy the entire input file to a new file without changing its bytes.

Module Program
    Sub Main()
        Dim contents As String = CommonLibrary.ReadFile("input.txt")
        CommonLibrary.WriteFile("output.txt", contents)
    End Sub
End Module
