Module Program
    Sub ApplyToEach(callback As System.Func(Of Long, Long))
        Dim values As Long() = {1, 2, 3}
        For index As Long = 0 To values.Length - 1
            Dim value As Long = values(index)
            Console.WriteLine(callback.Invoke(value))
        Next
    End Sub

    Sub Main()
        ApplyToEach(Function(value As Long) As Long
            Return value * 3
        End Function)
    End Sub
End Module
