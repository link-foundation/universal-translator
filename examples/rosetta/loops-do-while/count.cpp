#include <iostream>

int main() {
    int count = 0;
    do {
        count++;
        std::cout << count << std::endl;
    } while (count % 6 != 0);
}
