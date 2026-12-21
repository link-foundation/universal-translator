' Compare texts in Unicode scalar order

Module Program
    ' Universal Translator Unicode scalar operation: ut_scalar_compare
    Function ut_scalar_compare(left As String, right As String) As Long
        Dim offset As Integer = 0
        While offset < left.Length AndAlso offset < right.Length
            Dim a As Integer = Char.ConvertToUtf32(left, offset)
            Dim b As Integer = Char.ConvertToUtf32(right, offset)
            If a <> b Then Return If(a < b, -1L, 1L)
            offset += If(a > 65535, 2, 1)
        End While
        Return left.Length.CompareTo(right.Length)
    End Function

    Sub Main()
        Console.WriteLine(ut_scalar_compare("😀", ""))
        Console.WriteLine(ut_scalar_compare("cat", "catalog"))
        Console.WriteLine(ut_scalar_compare("café", "café"))
        Console.WriteLine(ut_scalar_compare("é", "é"))
    End Sub
End Module
