var stack = ut_stack_create();
ut_stack_push(stack, 1);
ut_stack_push(stack, 2);
show_debug_message(ut_stack_peek(stack));
show_debug_message(ut_stack_pop(stack));
show_debug_message(ut_stack_pop(stack));
show_debug_message(ut_stack_size(stack));
