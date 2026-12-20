// Print each command-line argument in order.

#include "common_library.hpp"
#include <iostream>
#include <string>
#include <vector>

int main(int utNativeCount, char **utNativeArgs) {
    ut_set_process_arguments(utNativeCount, utNativeArgs);
    std::vector<std::string> arguments_list = process_arguments(false);
    for (auto argument : arguments_list) {
        std::cout << argument << std::endl;
    }
}
