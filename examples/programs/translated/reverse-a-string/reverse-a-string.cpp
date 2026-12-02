// Reverse the scalar values in a text

#include <iostream>
#include <string>
#include <vector>

// Universal Translator Unicode scalar operation: ut_scalar_characters
#include <vector>
static std::vector<std::string> ut_scalar_characters(const std::string& text) {
    std::vector<std::string> result;
    for (std::size_t offset = 0; offset < text.size();) {
        auto end = offset + 1;
        while (end < text.size() &&
               (static_cast<unsigned char>(text[end]) & 0xC0) == 0x80) ++end;
        result.push_back(text.substr(offset, end - offset));
        offset = end;
    }
    return result;
}

int main() {
    std::string input = "a😀é";
    std::string reversed = "";
    std::vector<std::string> characters = ut_scalar_characters(input);
    for (auto scalar : characters) {
        reversed = scalar + reversed;
    }
    std::cout << reversed << std::endl;
}
