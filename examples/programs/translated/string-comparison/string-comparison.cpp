// Compare texts in Unicode scalar order

#include <iostream>
#include <string>

// Universal Translator Unicode scalar operation: ut_scalar_compare
static int ut_scalar_compare(const std::string& left, const std::string& right) {
    const int order = left.compare(right);
    return (order > 0) - (order < 0);
}

int main() {
    std::cout << ut_scalar_compare("😀", "") << std::endl;
    std::cout << ut_scalar_compare("cat", "catalog") << std::endl;
    std::cout << ut_scalar_compare("café", "café") << std::endl;
    std::cout << ut_scalar_compare("é", "é") << std::endl;
}
