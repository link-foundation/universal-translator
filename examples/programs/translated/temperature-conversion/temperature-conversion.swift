// Convert temperatures between Celsius and Fahrenheit
func toFahrenheit(_ celsius: Double) -> Double {
    return celsius * 9.0 / 5.0 + 32.0
}

func toCelsius(_ fahrenheit: Double) -> Double {
    return (fahrenheit - 32.0) * 5.0 / 9.0
}

print(toFahrenheit(37.5))
print(toFahrenheit(-17.5))
print(toCelsius(99.5))
print(toCelsius(0.5))
