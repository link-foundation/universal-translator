var queue = ut_queue_create();
ut_queue_enqueue(queue, 1);
ut_queue_enqueue(queue, 2);
show_debug_message(ut_queue_peek(queue));
show_debug_message(ut_queue_dequeue(queue));
show_debug_message(ut_queue_dequeue(queue));
show_debug_message(ut_queue_size(queue));
