local common_library = require("common_library")

local stack = common_library.stack_create()
common_library.stack_push(stack, 1)
common_library.stack_push(stack, 2)
print(common_library.stack_peek(stack))
print(common_library.stack_pop(stack))
print(common_library.stack_pop(stack))
print(common_library.stack_size(stack))
