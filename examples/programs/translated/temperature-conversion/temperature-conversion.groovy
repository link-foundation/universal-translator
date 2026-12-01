// Convert temperatures between Celsius and Fahrenheit
double toFahrenheit(double celsius) {
    return celsius * 9.0 / 5.0 + 32.0
}

double toCelsius(double fahrenheit) {
    return (fahrenheit - 32.0) * 5.0 / 9.0
}

println(toFahrenheit(37.5))
println(toFahrenheit(-17.5))
println(toCelsius(99.5))
println(toCelsius(0.5))
