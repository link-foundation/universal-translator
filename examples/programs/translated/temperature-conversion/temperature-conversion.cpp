#include <iostream>

// Convert temperatures between Celsius and Fahrenheit
double to_fahrenheit(double celsius) {
    return celsius * 9.0 / 5.0 + 32.0;
}

double to_celsius(double fahrenheit) {
    return (fahrenheit - 32.0) * 5.0 / 9.0;
}

int main() {
    std::cout << to_fahrenheit(37.5) << std::endl;
    std::cout << to_fahrenheit(-17.5) << std::endl;
    std::cout << to_celsius(99.5) << std::endl;
    std::cout << to_celsius(0.5) << std::endl;
}
