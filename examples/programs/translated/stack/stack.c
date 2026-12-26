#include "common_library.h"
#include <stdio.h>

int main(void) {
    ut_collection stack = stack_create();
    stack_push(stack, 1);
    stack_push(stack, 2);
    printf("%d\n", stack_peek(stack));
    printf("%d\n", stack_pop(stack));
    printf("%d\n", stack_pop(stack));
    printf("%d\n", stack_size(stack));
}
