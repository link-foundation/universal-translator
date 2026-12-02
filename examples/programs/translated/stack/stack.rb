require_relative "common_library"

stack = stack_create()
stack_push(stack, 1)
stack_push(stack, 2)
puts stack_peek(stack)
puts stack_pop(stack)
puts stack_pop(stack)
puts stack_size(stack)
