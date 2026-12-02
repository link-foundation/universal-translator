// Convert temperatures between Celsius and Fahrenheit
fun toFahrenheit(celsius: Double): Double {
    return celsius * 9.0 / 5.0 + 32.0
}

fun toCelsius(fahrenheit: Double): Double {
    return (fahrenheit - 32.0) * 5.0 / 9.0
}

fun main() {
    println(toFahrenheit(37.5))
    println(toFahrenheit(-17.5))
    println(toCelsius(99.5))
    println(toCelsius(0.5))
}
