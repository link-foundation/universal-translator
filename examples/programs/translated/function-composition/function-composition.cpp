#include <iostream>
#include <functional>

int square(int value) {
    return value * value;
}

int add_one(int value) {
    return value + 1;
}

std::function<int(int)> compose(std::function<int(int)> outer, std::function<int(int)> inner) {
    return [=](int value) -> int {
        return outer(inner(value));
    };
}

int main() {
    std::function<int(int)> square_after_add = compose(square, add_one);
    std::function<int(int)> add_after_square = compose(add_one, square);
    std::cout << square_after_add(4) << std::endl;
    std::cout << add_after_square(4) << std::endl;
    std::cout << compose(square_after_add, add_after_square)(2) << std::endl;
}
