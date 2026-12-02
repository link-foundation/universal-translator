#include <iostream>
#include <functional>

std::function<int(int)> make_adder(int offset) {
    int scale = 2;
    std::function<int(int)> add = [=](int value) -> int {
        return value + offset * scale;
    };
    return add;
}

int main() {
    std::function<int(int)> add_six = make_adder(3);
    std::function<int(int)> add_ten = make_adder(5);
    std::cout << add_six(10) << std::endl;
    std::cout << add_ten(10) << std::endl;
    std::cout << add_six(20) << std::endl;
}
