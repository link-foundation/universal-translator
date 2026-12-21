public final class IntegerProducts {
    private static int product(int first, int second) {
        return first * second;
    }

    public static void main(String[] args) {
        System.out.println(product(-2147483648, -1));
        System.out.println(product(2147483647, 2147483647));
        System.out.println(product(65536, 65536));
        System.out.println(product(2147483647, 2));
        System.out.println(product(-9, 7));
        System.out.println(product(17, -3));
    }
}
