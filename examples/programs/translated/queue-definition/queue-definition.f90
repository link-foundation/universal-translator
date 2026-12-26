program main
    use common_library
    implicit none
    integer(8) :: queue

    queue = queue_create()
    call queue_enqueue(queue, 1_8)
    call queue_enqueue(queue, 2_8)
    print '(*(g0))', queue_peek(queue)
    print '(*(g0))', queue_dequeue(queue)
    print '(*(g0))', queue_dequeue(queue)
    print '(*(g0))', queue_size(queue)
end program main
