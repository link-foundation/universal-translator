Module Program
    ' Universal Translator UTF-16 operation: ut_utf16_length
    Function ut_utf16_length(text As String) As Long
        Return text.Length
    End Function

    Sub Main()
        ' Find an absolute value and count the elements of an array and a string.
        Dim signedValue As Long = -4
        Dim items As Long() = {1, 2, 3}
        Dim text As String = "a😀"
        Console.WriteLine(System.Math.Abs(signedValue))
        Console.WriteLine(items.Length)
        Console.WriteLine(ut_utf16_length(text))
    End Sub
End Module
