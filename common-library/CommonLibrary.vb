' Stream and file operations of the common library for Visual Basic .NET.
Imports System.IO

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

    Function AppendValue(Of T)(values As T(), item As T) As T()
        Array.Resize(values, values.Length + 1)
        values(values.Length - 1) = item
        Return values
    End Function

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

    Function IsFile(path As String) As Boolean
        If Not File.Exists(path) Then Return False
        Dim target = File.ResolveLinkTarget(System.IO.Path.GetFullPath(path), True)
        Return target Is Nothing OrElse File.Exists(target.FullName)
    End Function

    Function IsDirectory(path As String) As Boolean
        Return Directory.Exists(path)
    End Function

    Function IsSymlink(path As String) As Boolean
        Return New FileInfo(path).LinkTarget IsNot Nothing
    End Function

    Private Function CompareNames(a As String, b As String) As Integer
        Dim i As Integer = 0
        While i < a.Length AndAlso i < b.Length
            Dim x = Char.ConvertToUtf32(a, i)
            Dim y = Char.ConvertToUtf32(b, i)
            If x <> y Then Return x - y
            i += If(x > 65535, 2, 1)
        End While
        Return a.Length - b.Length
    End Function

    Function ListDirectory(path As String) As String()
        Dim names = Array.ConvertAll(Directory.GetFileSystemEntries(path), Function(name) System.IO.Path.GetFileName(name))
        Array.Sort(names, AddressOf CompareNames)
        Return names
    End Function

    Function RealPath(filename As String) As String
        Dim root = Path.GetPathRoot(filename)
        Dim current = If(String.IsNullOrEmpty(root), Directory.GetCurrentDirectory(), root)
        For Each part As String In filename.Substring(root.Length).Split(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar)
            If part.Length = 0 Then Continue For
            Dim candidate = Path.GetFullPath(Path.Combine(current, part))
            Dim entry As FileSystemInfo
            If Directory.Exists(candidate) Then
                entry = New DirectoryInfo(candidate)
            Else
                entry = New FileInfo(candidate)
            End If
            If Not entry.Exists Then Throw New FileNotFoundException(candidate)
            current = If(entry.ResolveLinkTarget(True), entry).FullName
        Next
        If Not Directory.Exists(current) AndAlso Not IsFile(current) Then Throw New FileNotFoundException(current)
        Return current
    End Function

    Function FileSize(path As String) As Long
        Return New FileInfo(RealPath(path)).Length
    End Function

    Sub MakeDirectory(filename As String)
        If Directory.Exists(filename) Then Return
        If Not Directory.Exists(Path.GetDirectoryName(Path.GetFullPath(filename))) Then Throw New DirectoryNotFoundException(filename)
        Directory.CreateDirectory(filename)
    End Sub

    Sub RemoveDirectory(path As String)
        If IsSymlink(path) Then Throw New IOException(path)
        Directory.Delete(path)
    End Sub

    Sub RemoveFile(path As String)
        If Not File.Exists(path) AndAlso Not IsSymlink(path) Then Throw New FileNotFoundException(path)
        File.Delete(path)
    End Sub

    Sub RenamePath(path As String, destination As String)
        If Directory.Exists(path) Then
            Directory.Move(path, destination)
        Else
            File.Move(path, destination)
        End If
    End Sub

    Function TryTruncateFile(path As String, size As Long) As Boolean
        Try
            If size < 0 OrElse Not IsFile(path) Then Return False
            Using stream = File.Open(path, FileMode.Open, FileAccess.Write)
                If size >= stream.Length Then Return False
                stream.SetLength(size)
            End Using
            Return True
        Catch ex As IOException
            Return False
        Catch ex As UnauthorizedAccessException
            Return False
        End Try
    End Function
End Module
