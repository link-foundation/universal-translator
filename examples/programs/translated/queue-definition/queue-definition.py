from common_library import queue_create, queue_enqueue, queue_peek, queue_dequeue, queue_size

queue = queue_create()
queue_enqueue(queue, 1)
queue_enqueue(queue, 2)
print(queue_peek(queue))
print(queue_dequeue(queue))
print(queue_dequeue(queue))
print(queue_size(queue))
