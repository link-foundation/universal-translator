#include <iostream>
#include <charconv>
#include <cmath>
#include <string>

// Writes a real using the shortest round-tripping decimal.
static std::string ut_real_text(double value) {
    if (std::isnan(value)) return "NaN";
    if (std::isinf(value)) return value < 0 ? "-Infinity" : "Infinity";
    if (value == 0) return std::signbit(value) ? "-0" : "0";

    // A scientific binary64 string needs at most 24 characters.
    char buffer[64];
    const auto result = std::to_chars(buffer, buffer + sizeof(buffer), value, std::chars_format::scientific);
    const std::string scientific(buffer, result.ptr);
    const auto marker = scientific.find('e');
    const int exponent = std::stoi(scientific.substr(marker + 1));
    if (exponent < -6 || exponent >= 21) {
        return scientific.substr(0, marker) + "e" + (exponent < 0 ? "" : "+") + std::to_string(exponent);
    }

    const int sign = value < 0 ? 1 : 0;
    std::string digits = scientific.substr(sign, marker - sign);
    if (digits.size() > 1) digits.erase(1, 1);
    const int point = exponent + 1;
    const int length = static_cast<int>(digits.size());
    if (point <= 0) {
        digits = "0." + std::string(-point, '0') + digits;
    } else if (point < length) {
        digits.insert(point, 1, '.');
    } else {
        digits.append(point - length, '0');
    }
    return scientific.substr(0, sign) + digits;
}

// Convert temperatures between Celsius and Fahrenheit
double to_fahrenheit(double celsius) {
    return celsius * 9.0 / 5.0 + 32.0;
}

double to_celsius(double fahrenheit) {
    return (fahrenheit - 32.0) * 5.0 / 9.0;
}

int main() {
    std::cout << ut_real_text(to_fahrenheit(37.5)) << std::endl;
    std::cout << ut_real_text(to_fahrenheit(-17.5)) << std::endl;
    std::cout << ut_real_text(to_celsius(99.5)) << std::endl;
    std::cout << ut_real_text(to_celsius(0.5)) << std::endl;
}
