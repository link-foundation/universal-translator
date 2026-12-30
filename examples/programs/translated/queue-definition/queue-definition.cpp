#include "common_library.hpp"
#include <iostream>

int main() {
    auto queue = queue_create();
    queue_enqueue(queue, 1);
    queue_enqueue(queue, 2);
    std::cout << queue_peek(queue) << std::endl;
    std::cout << queue_dequeue(queue) << std::endl;
    std::cout << queue_dequeue(queue) << std::endl;
    std::cout << queue_size(queue) << std::endl;
}
