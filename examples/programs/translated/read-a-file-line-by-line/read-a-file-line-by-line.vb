' Print each line of a UTF-8 file.

Module Program
    Sub Main()
        Dim lines As String() = CommonLibrary.ReadFileLines("input.txt")
        For index As Long = 0 To lines.Length - 1
            Dim line As String = lines(index)
            Console.WriteLine(line)
        Next
    End Sub
End Module
