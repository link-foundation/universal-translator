public class IntegerBranches {
    public static void main(String[] args) {
        int value = -8;
        int result;
        if (value >= 0) {
            result = 5;
        } else {
            result = 6;
        }
        if (result != value) {
            result++;
            if (value < 2) {
                System.out.println(result);
            }
        }
        if (result == 6) {
            System.out.println(-1);
        }
        System.out.println(result);
    }
}
