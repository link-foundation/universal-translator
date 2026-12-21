#include <iostream>

int main() {
    for (int value = 1; value <= 10; value++) {
        if (value % 5 == 0) {
            std::cout << value << std::endl;
            continue;
        }
        std::cout << value << ", ";
    }
}
