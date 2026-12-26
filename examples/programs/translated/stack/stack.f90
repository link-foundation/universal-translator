program main
    use common_library
    implicit none
    integer(8) :: stack

    stack = stack_create()
    call stack_push(stack, 1_8)
    call stack_push(stack, 2_8)
    print '(*(g0))', stack_peek(stack)
    print '(*(g0))', stack_pop(stack)
    print '(*(g0))', stack_pop(stack)
    print '(*(g0))', stack_size(stack)
end program main
