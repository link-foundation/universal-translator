public class IntegerWrap {
    public static void main(String[] args) {
        int max = 2147483647;
        int min = -2147483648;
        System.out.println(max + 1);
        System.out.println(min - 1);
        System.out.println(1 - min);
        System.out.println(min - min);
        System.out.println(max + max);
        int sum = 0;
        for (int step = 1; step <= 3; step++) {
            sum += step;
        }
        System.out.println(sum);
    }
}
