#include <stdio.h>

/* Convert temperatures between Celsius and Fahrenheit */
double to_fahrenheit(double celsius) {
    return celsius * 9.0 / 5.0 + 32.0;
}

double to_celsius(double fahrenheit) {
    return (fahrenheit - 32.0) * 5.0 / 9.0;
}

int main(void) {
    printf("%g\n", to_fahrenheit(37.5));
    printf("%g\n", to_fahrenheit(-17.5));
    printf("%g\n", to_celsius(99.5));
    printf("%g\n", to_celsius(0.5));
}
