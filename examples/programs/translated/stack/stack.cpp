#include "common_library.hpp"
#include <iostream>

int main() {
    auto stack = stack_create();
    stack_push(stack, 1);
    stack_push(stack, 2);
    std::cout << stack_peek(stack) << std::endl;
    std::cout << stack_pop(stack) << std::endl;
    std::cout << stack_pop(stack) << std::endl;
    std::cout << stack_size(stack) << std::endl;
}
