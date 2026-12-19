public final class Main {
    private static int digitSum(int n, int base) {
        int result = 0;
        while (n > 0) {
            result += n % base;
            n = n / base;
        }
        return result;
    }

    public static void main(String[] args) {
        System.out.println(digitSum(1, 10));
        System.out.println(digitSum(1234, 10));
        System.out.println(digitSum(254, 16));
        System.out.println(digitSum(3854, 16));
        System.out.println(digitSum(0, 7));
        System.out.println(digitSum(2147483647, 2));
        System.out.println(digitSum(46655, 36));
    }
}
