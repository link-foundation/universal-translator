public class LongBranches {
    public static void main(String[] args) {
        long lower = -17;
        long upper = 4;
        if (lower < upper) {
            System.out.println(lower);
        }
        if (lower == upper) {
            System.out.println(1);
        } else {
            System.out.println(upper);
        }
        System.out.println(lower >= upper ? 3 : 2);
    }
}
