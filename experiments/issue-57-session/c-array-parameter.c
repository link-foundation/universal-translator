#include <stdio.h>

double squares(const double values[], int count) {
    double total = 0.0;
    for (int index = 0; index < count; index++) {
        double value = values[index];
        total += value * value;
    }
    return total;
}

int main(void) {
    double samples[] = {1.5, -2.25, 4.0};
    printf("%g\n", squares(samples, 0));
    printf("%g\n", squares(samples, 1));
    printf("%g\n", squares(samples, 3));
}
