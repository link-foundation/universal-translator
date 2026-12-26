#include "common_library.hpp"
#include "common_library_system.h"
#include <iostream>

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

int main() {
    ut_thread_handle first = start_count();
    ut_thread_handle second = thread_start(double_);
    std::cout << collect(first) << std::endl;
    std::cout << thread_join(second) << std::endl;
}
