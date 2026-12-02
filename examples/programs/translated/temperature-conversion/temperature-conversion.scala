object Main {
    // Convert temperatures between Celsius and Fahrenheit
    def toFahrenheit(celsius: Double): Double = {
        return celsius * 9.0 / 5.0 + 32.0
    }

    def toCelsius(fahrenheit: Double): Double = {
        return (fahrenheit - 32.0) * 5.0 / 9.0
    }

    def main(args: Array[String]): Unit = {
        println(toFahrenheit(37.5))
        println(toFahrenheit(-17.5))
        println(toCelsius(99.5))
        println(toCelsius(0.5))
    }
}
