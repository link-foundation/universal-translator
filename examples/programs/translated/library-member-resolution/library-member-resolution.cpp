#include <iostream>
#include <cmath>
#include <string>
#include <vector>

// Universal Translator UTF-16 operation: ut_utf16_length
static int ut_utf16_length(const std::string& text) {
    int count = 0;
    for (unsigned char byte : text) {
        if ((byte & 0xC0) != 0x80) count += (byte >= 0xF0) ? 2 : 1;
    }
    return count;
}

int main() {
    // Find an absolute value and count the elements of an array and a string.
    int signed_value = -4;
    std::vector<int> items = {1, 2, 3};
    std::string text = "a😀";
    std::cout << std::abs(signed_value) << std::endl;
    std::cout << (int) items.size() << std::endl;
    std::cout << ut_utf16_length(text) << std::endl;
}
