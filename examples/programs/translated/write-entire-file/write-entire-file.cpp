// Copy the entire input file to a new file without changing its bytes.

#include "common_library.hpp"
#include <string>

int main() {
    std::string contents = read_file("input.txt");
    write_file("output.txt", contents);
}
