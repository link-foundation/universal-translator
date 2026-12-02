// Count non-overlapping occurrences of a substring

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

// Universal Translator Unicode scalar operation: ut_scalar_compare
static int ut_scalar_compare(const std::string& left, const std::string& right) {
    const int order = left.compare(right);
    return (order > 0) - (order < 0);
}

int occurrences(std::string haystack, std::string needle) {
    int width = ut_scalar_length(needle);
    if (width == 0) {
        return 0;
    }
    int count = 0;
    int index = 0;
    int size = ut_scalar_length(haystack);
    while (index + width <= size) {
        if (ut_scalar_compare(ut_scalar_slice(haystack, index, index + width), needle) == 0) {
            count += 1;
            index += width;
        } else {
            index += 1;
        }
    }
    return count;
}

int main() {
    std::cout << occurrences("😀a😀a😀", "😀a") << std::endl;
    std::cout << occurrences("aaaaa", "aa") << std::endl;
    std::cout << occurrences("😀", "") << std::endl;
}
