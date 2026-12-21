public class Main {
    private static int gcd(int a, int b) {
        if (a < 0) {
            a = -a;
        }
        if (b < 0) {
            b = -b;
        }
        while (b != 0) {
            int remainder = a % b;
            a = b;
            b = remainder;
        }
        return a;
    }

    public static void main(String[] args) {
        System.out.println(gcd(1071, 462));
        System.out.println(gcd(462, 1071));
        System.out.println(gcd(-81, -57));
        System.out.println(gcd(27, -18));
        System.out.println(gcd(0, -42));
        System.out.println(gcd(-42, 0));
        System.out.println(gcd(0, 0));
        System.out.println(gcd(46368, 28657));
        System.out.println(gcd(40902, 24140));
    }
}
