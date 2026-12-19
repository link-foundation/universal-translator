public final class Main {
    private static int fibonacci(int index) {
        if (index < 2) {
            return index;
        }
        int older = 0;
        int newer = 1;
        while (index > 1) {
            int sum = older + newer;
            older = newer;
            newer = sum;
            index = index - 1;
        }
        return newer;
    }

    public static void main(String[] args) {
        System.out.println(fibonacci(0));
        System.out.println(fibonacci(1));
        System.out.println(fibonacci(2));
        System.out.println(fibonacci(7));
        System.out.println(fibonacci(12));
        System.out.println(fibonacci(20));
        System.out.println(fibonacci(40));
    }
}
