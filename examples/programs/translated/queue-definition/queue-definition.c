#include "common_library.h"
#include <stdio.h>

int main(void) {
    ut_collection queue = queue_create();
    queue_enqueue(queue, 1);
    queue_enqueue(queue, 2);
    printf("%d\n", queue_peek(queue));
    printf("%d\n", queue_dequeue(queue));
    printf("%d\n", queue_dequeue(queue));
    printf("%d\n", queue_size(queue));
}
