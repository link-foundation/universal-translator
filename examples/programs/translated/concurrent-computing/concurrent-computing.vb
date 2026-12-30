Module Program
    Function Count() As Long
        Return 6 * 7
    End Function

    Function Double_() As Long
        Return 2 * 11
    End Function

    Function StartCount() As UtThreadHandle
        Return CommonLibrary.ThreadStart(CType(AddressOf Count, System.Func(Of Long)))
    End Function

    Function Collect(worker As UtThreadHandle) As Long
        Return CommonLibrary.ThreadJoin(worker)
    End Function

    Sub Main()
        Dim first As UtThreadHandle = StartCount()
        Dim second As UtThreadHandle = CommonLibrary.ThreadStart(CType(AddressOf Double_, System.Func(Of Long)))
        Console.WriteLine(Collect(first))
        Console.WriteLine(CommonLibrary.ThreadJoin(second))
    End Sub
End Module
