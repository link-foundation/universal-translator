class Program {
    static void Main() {
        var stack = CommonLibrary.StackCreate();
        CommonLibrary.StackPush(stack, 1);
        CommonLibrary.StackPush(stack, 2);
        System.Console.WriteLine(CommonLibrary.StackPeek(stack));
        System.Console.WriteLine(CommonLibrary.StackPop(stack));
        System.Console.WriteLine(CommonLibrary.StackPop(stack));
        System.Console.WriteLine(CommonLibrary.StackSize(stack));
    }
}
