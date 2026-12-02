// Check if a text reads the same in both directions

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

// Universal Translator Unicode scalar operation: ut_scalar_at
static std::string ut_scalar_at(const std::string& text, int index) {
    if (index < 0) return "";
    for (std::size_t offset = 0; offset < text.size(); ++offset) {
        if ((static_cast<unsigned char>(text[offset]) & 0xC0) == 0x80) continue;
        if (index-- != 0) continue;
        auto end = offset + 1;
        while (end < text.size() &&
               (static_cast<unsigned char>(text[end]) & 0xC0) == 0x80) ++end;
        return text.substr(offset, end - offset);
    }
    return "";
}

// Universal Translator Unicode scalar operation: ut_scalar_compare
static int ut_scalar_compare(const std::string& left, const std::string& right) {
    const int order = left.compare(right);
    return (order > 0) - (order < 0);
}

std::string palindrome(std::string input) {
    int size = ut_scalar_length(input);
    for (int index = 0; index < size; index++) {
        std::string first = ut_scalar_at(input, index);
        std::string last = ut_scalar_at(input, size - index - 1);
        if (ut_scalar_compare(first, last) != 0) {
            return "no";
        }
    }
    return "yes";
}

int main() {
    std::cout << palindrome("😀a😀") << std::endl;
    std::cout << palindrome("😀ab") << std::endl;
    std::cout << palindrome("") << std::endl;
}
