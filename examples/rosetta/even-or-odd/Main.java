public class Main {
    private static void parity(int value) {
        if (value % 2 != 0) {
            System.out.println("odd");
        } else {
            System.out.println("even");
        }
    }

    public static void main(String[] args) {
        parity(-2147483648);
        parity(-31);
        parity(-30);
        parity(-1);
        parity(0);
        parity(1);
        parity(2);
        parity(37);
        parity(46);
        parity(2147483647);
    }
}
