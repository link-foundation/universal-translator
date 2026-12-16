' Stream and file operations of the common library for Visual Basic .NET.
Module CommonLibrary
    Sub PrintLine(text As String)
        Console.Write(text & vbLf)
    End Sub

    Sub WriteText(text As String)
        Console.Write(text)
    End Sub

    Sub WriteInteger(number As Long)
        Console.Write(number)
    End Sub

    Sub EndLine()
        Console.Write(vbLf)
    End Sub

    Function ReadLine() As String
        Dim text As New System.Text.StringBuilder()
        Do
            Dim c As Integer = Console.Read()
            If c = -1 Then Return text.ToString()
            If c = 10 Then
                If text.Length > 0 AndAlso text(text.Length - 1) = ChrW(13) Then text.Length -= 1
                Return text.ToString()
            End If
            text.Append(ChrW(c))
        Loop
    End Function

    Function ReadFileBytes(path As String) As Long()
        Return Array.ConvertAll(System.IO.File.ReadAllBytes(path), Function(b) CLng(b))
    End Function

    Sub WriteFileBytes(path As String, values As Long())
        Dim data(values.Length - 1) As Byte
        For index As Integer = 0 To values.Length - 1
            If values(index) < 0 OrElse values(index) > 255 Then Throw New ArgumentOutOfRangeException()
            data(index) = CByte(values(index))
        Next
        System.IO.File.WriteAllBytes(path, data)
    End Sub
End Module
