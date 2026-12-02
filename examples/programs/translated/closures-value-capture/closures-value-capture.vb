Module Program
    Function MakeAdder(offset As Long) As System.Func(Of Long, Long)
        Dim scale As Long = 2
        Dim add As System.Func(Of Long, Long) = Function(value As Long) As Long
            Return value + offset * scale
        End Function
        Return add
    End Function

    Sub Main()
        Dim addSix As System.Func(Of Long, Long) = MakeAdder(3)
        Dim addTen As System.Func(Of Long, Long) = MakeAdder(5)
        Console.WriteLine(addSix.Invoke(10))
        Console.WriteLine(addTen.Invoke(10))
        Console.WriteLine(addSix.Invoke(20))
    End Sub
End Module
