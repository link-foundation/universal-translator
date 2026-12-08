' Count the scalar values in a text

Module Program
    ' Universal Translator Unicode scalar operation: ut_scalar_length
    Function ut_scalar_length(text As String) As Long
        Return Global.System.Text.Encoding.UTF32.GetByteCount(text) \ 4
    End Function

    Sub Main()
        Dim input As String = "a😀é"
        Console.WriteLine(ut_scalar_length(input))
        Console.WriteLine(ut_scalar_length(""))
    End Sub
End Module
