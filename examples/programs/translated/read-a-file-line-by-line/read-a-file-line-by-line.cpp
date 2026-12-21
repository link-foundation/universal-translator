// Print each line of a UTF-8 file.

#include "common_library.hpp"
#include <iostream>
#include <string>
#include <vector>

int main() {
    std::vector<std::string> lines = read_file_lines("input.txt");
    for (auto line : lines) {
        std::cout << line << std::endl;
    }
}
