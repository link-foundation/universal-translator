' Count non-overlapping occurrences of a substring

Module Program
    ' Universal Translator Unicode scalar operation: ut_scalar_length
    Function ut_scalar_length(text As String) As Long
        Return Global.System.Text.Encoding.UTF32.GetByteCount(text) \ 4
    End Function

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

    Function Occurrences(haystack As String, needle As String) As Long
        Dim width As Long = ut_scalar_length(needle)
        If width = 0 Then
            Return 0
        End If
        Dim count As Long = 0
        Dim index As Long = 0
        Dim size As Long = ut_scalar_length(haystack)
        While index + width <= size
            If ut_scalar_compare(ut_scalar_slice(haystack, index, index + width), needle) = 0 Then
                count += 1
                index += width
            Else
                index += 1
            End If
        End While
        Return count
    End Function

    Sub Main()
        Console.WriteLine(Occurrences("😀a😀a😀", "😀a"))
        Console.WriteLine(Occurrences("aaaaa", "aa"))
        Console.WriteLine(Occurrences("😀", ""))
    End Sub
End Module
