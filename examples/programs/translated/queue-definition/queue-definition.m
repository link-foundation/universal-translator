#import "CommonLibrary.h"
#import <stdio.h>

int main(void) {
    ut_collection queue = queueCreate();
    queueEnqueue(queue, 1);
    queueEnqueue(queue, 2);
    printf("%d\n", queuePeek(queue));
    printf("%d\n", queueDequeue(queue));
    printf("%d\n", queueDequeue(queue));
    printf("%d\n", queueSize(queue));
    return 0;
}
