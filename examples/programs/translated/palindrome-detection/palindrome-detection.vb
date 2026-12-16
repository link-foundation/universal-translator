' Check if a text reads the same in both directions

Module Program
    ' Universal Translator Unicode scalar operation: ut_scalar_length
    Function ut_scalar_length(text As String) As Long
        Return Global.System.Text.Encoding.UTF32.GetByteCount(text) \ 4
    End Function

    ' Universal Translator Unicode scalar operation: ut_scalar_at
    Function ut_scalar_at(text As String, index As Long) As String
        Dim offset As Integer = 0
        While index >= 0 AndAlso offset < text.Length
            Dim width As Integer = If(Char.IsHighSurrogate(text(offset)), 2, 1)
            If index = 0 Then Return text.Substring(offset, width)
            offset += width
            index -= 1
        End While
        Return ""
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

    Function Palindrome(input As String) As String
        Dim size As Long = ut_scalar_length(input)
        For index As Long = 0 To size - 1
            Dim first As String = ut_scalar_at(input, index)
            Dim last As String = ut_scalar_at(input, size - index - 1)
            If ut_scalar_compare(first, last) <> 0 Then
                Return "no"
            End If
        Next
        Return "yes"
    End Function

    Sub Main()
        Console.WriteLine(Palindrome("😀a😀"))
        Console.WriteLine(Palindrome("😀ab"))
        Console.WriteLine(Palindrome(""))
    End Sub
End Module
