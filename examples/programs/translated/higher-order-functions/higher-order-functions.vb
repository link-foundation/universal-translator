Module Program
    Function Double_(value As Long) As Long
        Return value * 2
    End Function

    Function ApplyTwice(callback As System.Func(Of Long, Long), value As Long) As Long
        Return callback.Invoke(callback.Invoke(value))
    End Function

    Sub Main()
        Dim operation As System.Func(Of Long, Long) = CType(AddressOf Double_, System.Func(Of Long, Long))
        Console.WriteLine(ApplyTwice(operation, 7))
        Console.WriteLine(ApplyTwice(Function(value As Long) As Long
            Return value + 3
        End Function, 7))
    End Sub
End Module
