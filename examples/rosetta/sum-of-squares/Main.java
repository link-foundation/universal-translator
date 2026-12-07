public class Main {
    private static double squaredNorm(double[] vector) {
        double result = 0.0;
        for (double coordinate : vector) {
            result += coordinate * coordinate;
        }
        return result;
    }

    public static void main(String[] args) {
        double[] empty = {};
        double[] single = {-2.5};
        double[] whole = {-3, 4, -12};
        double[] fractions = {1.5, -2.25, 4.0};
        double[] mixed = {-0.5, 0, 3, 2.75, -1.0, 0.125};
        System.out.println(squaredNorm(empty));
        System.out.println(squaredNorm(single));
        System.out.println(squaredNorm(whole));
        System.out.println(squaredNorm(fractions));
        System.out.println(squaredNorm(mixed));
    }
}
