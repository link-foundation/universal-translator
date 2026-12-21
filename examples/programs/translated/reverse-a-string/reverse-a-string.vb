' Reverse the scalar values in a text

Module Program
    ' Universal Translator Unicode scalar operation: ut_scalar_characters
    Function ut_scalar_characters(text As String) As String()
        Dim result As New Global.System.Collections.Generic.List(Of String)()
        Dim offset As Integer = 0
        While offset < text.Length
            Dim width As Integer = If(Char.IsSurrogatePair(text, offset), 2, 1)
            result.Add(text.Substring(offset, width))
            offset += width
        End While
        Return result.ToArray()
    End Function

    Sub Main()
        Dim input As String = "a😀é"
        Dim reversed As String = ""
        Dim characters As String() = ut_scalar_characters(input)
        For index As Long = 0 To characters.Length - 1
            Dim scalar As String = characters(index)
            reversed = $"{scalar}{reversed}"
        Next
        Console.WriteLine(reversed)
    End Sub
End Module
