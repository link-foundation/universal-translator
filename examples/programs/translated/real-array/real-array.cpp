#include <iostream>
#include <vector>

int main() {
    // Real array values retain their fractional part when stored and read.
    std::vector<double> measurements = {1.0, 2.5};
    measurements[0] = measurements[0] + 2.75;
    measurements[1] = measurements[1] - 43;
    std::cout << (int) measurements.size() << std::endl;
    std::cout << measurements[0] << std::endl;
    std::cout << measurements[1] << std::endl;
}
