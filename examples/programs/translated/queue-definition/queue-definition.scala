object Main {
    def main(args: Array[String]): Unit = {
        val queue = CommonLibrary.queueCreate();
        CommonLibrary.queueEnqueue(queue, 1)
        CommonLibrary.queueEnqueue(queue, 2)
        println(CommonLibrary.queuePeek(queue))
        println(CommonLibrary.queueDequeue(queue))
        println(CommonLibrary.queueDequeue(queue))
        println(CommonLibrary.queueSize(queue))
    }
}
