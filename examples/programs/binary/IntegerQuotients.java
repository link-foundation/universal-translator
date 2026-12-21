public final class IntegerQuotients {
    private static int quotient(int dividend, int divisor) {
        return dividend / divisor;
    }

    public static void main(String[] args) {
        System.out.println(quotient(9, 2));
        System.out.println(quotient(-9, 2));
        System.out.println(quotient(9, -2));
        System.out.println(quotient(-9, -2));
        System.out.println(quotient(-1, 2));
        System.out.println(quotient(-2147483648, -1));
        System.out.println(quotient(-2147483648, 1));
        System.out.println(quotient(2147483647, -1));
    }
}
