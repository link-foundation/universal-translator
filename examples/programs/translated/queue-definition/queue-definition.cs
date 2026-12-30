class Program {
    static void Main() {
        var queue = CommonLibrary.QueueCreate();
        CommonLibrary.QueueEnqueue(queue, 1);
        CommonLibrary.QueueEnqueue(queue, 2);
        System.Console.WriteLine(CommonLibrary.QueuePeek(queue));
        System.Console.WriteLine(CommonLibrary.QueueDequeue(queue));
        System.Console.WriteLine(CommonLibrary.QueueDequeue(queue));
        System.Console.WriteLine(CommonLibrary.QueueSize(queue));
    }
}
