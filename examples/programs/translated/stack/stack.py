from common_library import stack_create, stack_push, stack_peek, stack_pop, stack_size

stack = stack_create()
stack_push(stack, 1)
stack_push(stack, 2)
print(stack_peek(stack))
print(stack_pop(stack))
print(stack_pop(stack))
print(stack_size(stack))
