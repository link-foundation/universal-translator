' Print each command-line argument in order.

Module Program
    Sub Main()
        Dim argumentsList As String() = CommonLibrary.ProcessArguments(False)
        For index As Long = 0 To argumentsList.Length - 1
            Dim argument As String = argumentsList(index)
            Console.WriteLine(argument)
        Next
    End Sub
End Module
