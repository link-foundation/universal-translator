#include <iostream>
#include <string>

// Repeat a text a given number of times
std::string repeat(std::string text, int count) {
    std::string result = "";
    for (int index = 0; index < count; index++) {
        result = result + text;
    }
    return result;
}

int main() {
    std::cout << repeat("ha", 5) << std::endl;
    std::cout << repeat("*", 3) << std::endl;
}
