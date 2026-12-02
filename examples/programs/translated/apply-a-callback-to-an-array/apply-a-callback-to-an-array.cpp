#include <iostream>
#include <functional>
#include <vector>

void apply_to_each(std::function<int(int)> callback) {
    std::vector<int> values = {1, 2, 3};
    for (int value : values) {
        std::cout << callback(value) << std::endl;
    }
}

int main() {
    apply_to_each([=](int value) -> int {
        return value * 3;
    });
}
