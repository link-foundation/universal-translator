#include <iostream>
#include <functional>

int double_(int value) {
    return value * 2;
}

int apply_twice(std::function<int(int)> callback, int value) {
    return callback(callback(value));
}

int main() {
    std::function<int(int)> operation = double_;
    std::cout << apply_twice(operation, 7) << std::endl;
    std::cout << apply_twice([=](int value) -> int {
        return value + 3;
    }, 7) << std::endl;
}
