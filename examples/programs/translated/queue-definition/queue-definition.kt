fun main() {
    val queue = utQueueCreate()
    utQueueEnqueue(queue, 1)
    utQueueEnqueue(queue, 2)
    println(utQueuePeek(queue))
    println(utQueueDequeue(queue))
    println(utQueueDequeue(queue))
    println(utQueueSize(queue))
}
