public class IntegerNegate {
    private static int negate(int value) {
        return -value;
    }

    public static void main(String[] args) {
        System.out.println(negate(-2147483648));
        System.out.println(negate(2147483647));
        System.out.println(negate(-17));
        System.out.println(negate(0));
    }
}
