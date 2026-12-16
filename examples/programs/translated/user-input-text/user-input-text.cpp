// Read and print one line supplied on standard input.

#include "common_library.hpp"
#include <iostream>
#include <string>

int main() {
    std::string line = read_line();
    std::cout << line << std::endl;
}
