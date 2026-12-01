import std.stdio;

// Convert temperatures between Celsius and Fahrenheit
double toFahrenheit(double celsius) {
    return celsius * 9.0 / 5.0 + 32.0;
}

double toCelsius(double fahrenheit) {
    return (fahrenheit - 32.0) * 5.0 / 9.0;
}

void main() {
    writeln(toFahrenheit(37.5));
    writeln(toFahrenheit(-17.5));
    writeln(toCelsius(99.5));
    writeln(toCelsius(0.5));
}
