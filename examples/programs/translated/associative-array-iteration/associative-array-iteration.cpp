#include "common_library.hpp"
#include <iostream>
#include <string>
#include <vector>

int main() {
    auto colors = map_create();
    map_set(colors, "red", 3);
    map_set(colors, "blue", 2);
    map_set(colors, "amber", 1);
    std::vector<std::string> keys = map_keys(colors);
    for (auto key : keys) {
        std::cout << key << " " << map_get(colors, key) << std::endl;
    }
}
