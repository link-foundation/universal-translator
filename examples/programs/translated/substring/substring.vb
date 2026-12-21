' Extract a range by scalar position

Module Program
    ' Universal Translator Unicode scalar operation: ut_scalar_slice
    Function ut_scalar_slice(text As String, first As Long, last As Long) As String
        Dim position As Long = 0
        Dim offset As Integer = 0
        Dim beginAt As Integer = -1
        While offset < text.Length AndAlso position < last
            If position >= first AndAlso beginAt < 0 Then beginAt = offset
            offset += If(Char.IsHighSurrogate(text(offset)), 2, 1)
            position += 1
        End While
        If beginAt < 0 Then Return ""
        Return text.Substring(beginAt, offset - beginAt)
    End Function

    Sub Main()
        Dim input As String = "a😀éz"
        Console.WriteLine(ut_scalar_slice(input, 1, 4))
        Console.WriteLine(ut_scalar_slice(input, -2, 2))
        Console.WriteLine(ut_scalar_slice(input, 4, 2))
    End Sub
End Module
