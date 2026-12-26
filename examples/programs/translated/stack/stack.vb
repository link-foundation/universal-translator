Module Program
    Sub Main()
        Dim stack As Object = CommonLibrary.StackCreate()
        CommonLibrary.StackPush(stack, 1)
        CommonLibrary.StackPush(stack, 2)
        Console.WriteLine(CommonLibrary.StackPeek(stack))
        Console.WriteLine(CommonLibrary.StackPop(stack))
        Console.WriteLine(CommonLibrary.StackPop(stack))
        Console.WriteLine(CommonLibrary.StackSize(stack))
    End Sub
End Module
