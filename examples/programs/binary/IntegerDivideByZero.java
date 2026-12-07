public final class IntegerDivideByZero {
    private static int quotient(int dividend, int divisor) {
        return dividend / divisor;
    }

    public static void main(String[] args) {
        System.out.println("before division");
        System.out.println(quotient(10, 0));
        System.out.println("after division");
    }
}
