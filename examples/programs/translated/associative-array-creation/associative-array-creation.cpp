#include "common_library.hpp"
#include <iostream>

int main() {
    auto colors = map_create();
    map_set(colors, "blue", 2);
    map_set(colors, "red", 1);
    map_set(colors, "blue", 3);
    std::cout << map_size(colors) << std::endl;
    std::cout << map_get(colors, "blue") << std::endl;
}
