# Convert temperatures between Celsius and Fahrenheit
proc toFahrenheit(celsius: float): float =
    return celsius * 9.0 / 5.0 + 32.0

proc toCelsius(fahrenheit: float): float =
    return (fahrenheit - 32.0) * 5.0 / 9.0

echo toFahrenheit(37.5)
echo toFahrenheit(-17.5)
echo toCelsius(99.5)
echo toCelsius(0.5)
