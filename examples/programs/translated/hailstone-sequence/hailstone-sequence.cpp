// Hailstone sequence in C++: count the steps to reach 1

#include <iostream>
#include <cstdint>

std::int64_t hailstone_steps(std::int64_t number) {
    std::int64_t steps = 0LL;
    while (number != 1LL) {
        if (number % 2LL == 0LL) {
            number /= 2LL;
        } else {
            number = 3LL * number + 1LL;
        }
        steps += 1LL;
    }
    return steps;
}

int main() {
    for (std::int64_t number = 1LL; number < 11LL; number++) {
        std::cout << number << " takes " << hailstone_steps(number) << " steps" << std::endl;
    }
}
