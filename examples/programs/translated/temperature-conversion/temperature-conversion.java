class Main {
    // Convert temperatures between Celsius and Fahrenheit
    static double toFahrenheit(double celsius) {
        return celsius * 9.0 / 5.0 + 32.0;
    }

    static double toCelsius(double fahrenheit) {
        return (fahrenheit - 32.0) * 5.0 / 9.0;
    }

    public static void main(String[] args) {
        System.out.println(toFahrenheit(37.5));
        System.out.println(toFahrenheit(-17.5));
        System.out.println(toCelsius(99.5));
        System.out.println(toCelsius(0.5));
    }
}
