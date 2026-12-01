Module Program
    ' Repeat a text a given number of times
    Function Repeat(text As String, count As Long) As String
        Dim result As String = ""
        For index As Long = 0 To count - 1
            result = $"{result}{text}"
        Next
        Return result
    End Function

    Sub Main()
        Console.WriteLine(Repeat("ha", 5))
        Console.WriteLine(Repeat("*", 3))
    End Sub
End Module
