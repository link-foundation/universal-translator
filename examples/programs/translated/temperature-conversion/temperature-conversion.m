#import <stdio.h>

/* Convert temperatures between Celsius and Fahrenheit */
double toFahrenheit(double celsius) {
    return celsius * 9.0 / 5.0 + 32.0;
}

double toCelsius(double fahrenheit) {
    return (fahrenheit - 32.0) * 5.0 / 9.0;
}

int main(void) {
    printf("%g\n", toFahrenheit(37.5));
    printf("%g\n", toFahrenheit(-17.5));
    printf("%g\n", toCelsius(99.5));
    printf("%g\n", toCelsius(0.5));
    return 0;
}
