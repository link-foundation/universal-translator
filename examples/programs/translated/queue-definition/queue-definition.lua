local common_library = require("common_library")

local queue = common_library.queue_create()
common_library.queue_enqueue(queue, 1)
common_library.queue_enqueue(queue, 2)
print(common_library.queue_peek(queue))
print(common_library.queue_dequeue(queue))
print(common_library.queue_dequeue(queue))
print(common_library.queue_size(queue))
