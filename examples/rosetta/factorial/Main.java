public final class Main {
    private static int factorial(int number) {
        int product = 1;
        for (int factor = 2; factor <= number; ++factor) {
            product = product * factor;
        }
        return product;
    }

    public static void main(String[] args) {
        System.out.println(factorial(0));
        System.out.println(factorial(1));
        System.out.println(factorial(5));
        System.out.println(factorial(10));
    }
}
