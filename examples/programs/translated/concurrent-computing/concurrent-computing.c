#include "common_library.h"
#include "common_library_system.h"
#include <stdio.h>

int count() {
    return 6 * 7;
}

int double_() {
    return 2 * 11;
}

ut_thread_handle start_count() {
    return thread_start(count);
}

int collect(ut_thread_handle worker) {
    return thread_join(worker);
}

int main(void) {
    ut_thread_handle first = start_count();
    ut_thread_handle second = thread_start(double_);
    printf("%d\n", collect(first));
    printf("%d\n", thread_join(second));
}
