Module Program
    Sub Main()
        Dim queue As Object = CommonLibrary.QueueCreate()
        CommonLibrary.QueueEnqueue(queue, 1)
        CommonLibrary.QueueEnqueue(queue, 2)
        Console.WriteLine(CommonLibrary.QueuePeek(queue))
        Console.WriteLine(CommonLibrary.QueueDequeue(queue))
        Console.WriteLine(CommonLibrary.QueueDequeue(queue))
        Console.WriteLine(CommonLibrary.QueueSize(queue))
    End Sub
End Module
