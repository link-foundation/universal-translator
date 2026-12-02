Module Program
    Function Square(value As Long) As Long
        Return value * value
    End Function

    Function AddOne(value As Long) As Long
        Return value + 1
    End Function

    Function Compose(outer As System.Func(Of Long, Long), inner As System.Func(Of Long, Long)) As System.Func(Of Long, Long)
        Return Function(value As Long) As Long
            Return outer.Invoke(inner.Invoke(value))
        End Function
    End Function

    Sub Main()
        Dim squareAfterAdd As System.Func(Of Long, Long) = Compose(CType(AddressOf Square, System.Func(Of Long, Long)), CType(AddressOf AddOne, System.Func(Of Long, Long)))
        Dim addAfterSquare As System.Func(Of Long, Long) = Compose(CType(AddressOf AddOne, System.Func(Of Long, Long)), CType(AddressOf Square, System.Func(Of Long, Long)))
        Console.WriteLine(squareAfterAdd.Invoke(4))
        Console.WriteLine(addAfterSquare.Invoke(4))
        Console.WriteLine(Compose(squareAfterAdd, addAfterSquare).Invoke(2))
    End Sub
End Module
