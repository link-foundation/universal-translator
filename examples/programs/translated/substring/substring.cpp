// Extract a range by scalar position

#include <iostream>
#include <string>

// Universal Translator Unicode scalar operation: ut_scalar_slice
static std::string ut_scalar_slice(const std::string& text, int start, int end) {
    if (start < 0) start = 0;
    if (end <= start) return "";
    int index = 0;
    auto begin = text.size(), finish = text.size();
    for (std::size_t offset = 0; offset < text.size(); ++offset) {
        if ((static_cast<unsigned char>(text[offset]) & 0xC0) == 0x80) continue;
        if (index == start) begin = offset;
        if (index == end) {
            finish = offset;
            break;
        }
        ++index;
    }
    return text.substr(begin, finish - begin);
}

int main() {
    std::string input = "a😀éz";
    std::cout << ut_scalar_slice(input, 1, 4) << std::endl;
    std::cout << ut_scalar_slice(input, -2, 2) << std::endl;
    std::cout << ut_scalar_slice(input, 4, 2) << std::endl;
}
