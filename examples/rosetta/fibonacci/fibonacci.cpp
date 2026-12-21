#include <iostream>

int fibonacci(int index) {
    if (index < 2) {
        return index;
    }
    int preceding = 0;
    int result = 1;
    while (index > 1) {
        int next = preceding + result;
        preceding = result;
        result = next;
        --index;
    }
    return result;
}

int main() {
    std::cout << fibonacci(0) << std::endl;
    std::cout << fibonacci(1) << std::endl;
    std::cout << fibonacci(2) << std::endl;
    std::cout << fibonacci(7) << std::endl;
    std::cout << fibonacci(12) << std::endl;
    std::cout << fibonacci(20) << std::endl;
    std::cout << fibonacci(40) << std::endl;
    return 0;
}
