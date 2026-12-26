#import "CommonLibrary.h"
#import "common_library_system.h"
#import <stdio.h>

int count() {
    return 6 * 7;
}

int double_() {
    return 2 * 11;
}

ut_thread_handle startCount() {
    return threadStart(count);
}

int collect(ut_thread_handle worker) {
    return threadJoin(worker);
}

int main(void) {
    ut_thread_handle first = startCount();
    ut_thread_handle second = threadStart(double_);
    printf("%d\n", collect(first));
    printf("%d\n", threadJoin(second));
    return 0;
}
