require_relative "common_library"

queue = queue_create()
queue_enqueue(queue, 1)
queue_enqueue(queue, 2)
puts queue_peek(queue)
puts queue_dequeue(queue)
puts queue_dequeue(queue)
puts queue_size(queue)
