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

    Function ProcessArguments(includeProgram As Boolean) As String()
        Dim args = System.Environment.GetCommandLineArgs()
        If includeProgram Then Return args
        Dim values(args.Length - 2) As String
        Array.Copy(args, 1, values, 0, values.Length)
        Return values
    End Function

    Function ReadCharacter() As String
        Dim value As Integer = Console.Read()
        If value = -1 Then Return ""
        Dim first As Char = ChrW(value)
        If Not Char.IsHighSurrogate(first) Then Return first.ToString()
        Dim second As Integer = Console.Read()
        If second = -1 OrElse Not Char.IsLowSurrogate(ChrW(second)) Then
            Throw New System.IO.InvalidDataException("Incomplete Unicode scalar")
        End If
        Return first & ChrW(second)
    End Function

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

    Private ReadOnly Utf8 As New System.Text.UTF8Encoding(False)

    Function ReadFile(path As String) As String
        Return Utf8.GetString(System.IO.File.ReadAllBytes(path))
    End Function

    Function ReadFileLines(path As String) As String()
        Dim lines = System.Text.RegularExpressions.Regex.Split(ReadFile(path), "\r?\n")
        If lines(lines.Length - 1) = "" Then Array.Resize(lines, lines.Length - 1)
        Return lines
    End Function

    Sub WriteFile(path As String, contents As String)
        System.IO.File.WriteAllText(path, contents, Utf8)
    End Sub

    Sub AppendFile(path As String, contents As String)
        System.IO.File.AppendAllText(path, contents, Utf8)
    End Sub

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
