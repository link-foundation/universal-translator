// Count the scalar values in a text

#include <iostream>
#include <string>

// Universal Translator Unicode scalar operation: ut_scalar_length
static int ut_scalar_length(const std::string& text) {
    int length = 0;
    for (unsigned char byte : text) {
        if ((byte & 0xC0) != 0x80) ++length;
    }
    return length;
}

int main() {
    std::string input = "a😀é";
    std::cout << ut_scalar_length(input) << std::endl;
    std::cout << ut_scalar_length("") << std::endl;
}
