class Program {
    /* Convert temperatures between Celsius and Fahrenheit */
    static double ToFahrenheit(double celsius) {
        return celsius * 9.0 / 5.0 + 32.0;
    }

    static double ToCelsius(double fahrenheit) {
        return (fahrenheit - 32.0) * 5.0 / 9.0;
    }

    static void Main() {
        System.Console.WriteLine(ToFahrenheit(37.5));
        System.Console.WriteLine(ToFahrenheit(-17.5));
        System.Console.WriteLine(ToCelsius(99.5));
        System.Console.WriteLine(ToCelsius(0.5));
    }
}
