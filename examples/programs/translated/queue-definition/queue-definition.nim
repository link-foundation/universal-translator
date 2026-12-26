import common_library

let queue = queueCreate()
queueEnqueue(queue, 1)
queueEnqueue(queue, 2)
echo queuePeek(queue)
echo queueDequeue(queue)
echo queueDequeue(queue)
echo queueSize(queue)
