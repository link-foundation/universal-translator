public final class Main {
    public static void main(String[] args) {
        int value = 1;
        while (value < 101) {
            if (value % 3 == 0) {
                if (value % 5 == 0) {
                    System.out.println("FizzBuzz");
                } else {
                    System.out.println("Fizz");
                }
            } else if (value % 5 == 0) {
                System.out.println("Buzz");
            } else {
                System.out.println(value);
            }
            value = value + 1;
        }
    }
}
