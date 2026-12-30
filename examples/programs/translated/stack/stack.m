#import "CommonLibrary.h"
#import <stdio.h>

int main(void) {
    ut_collection stack = stackCreate();
    stackPush(stack, 1);
    stackPush(stack, 2);
    printf("%d\n", stackPeek(stack));
    printf("%d\n", stackPop(stack));
    printf("%d\n", stackPop(stack));
    printf("%d\n", stackSize(stack));
    return 0;
}
