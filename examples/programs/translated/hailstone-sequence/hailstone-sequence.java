// Hailstone sequence in Java: count the steps to reach 1

class Main {
    static long hailstoneSteps(long number) {
        long steps = 0L;
        while (number != 1L) {
            if (number % 2L == 0L) {
                number /= 2L;
            } else {
                number = 3L * number + 1L;
            }
            steps += 1L;
        }
        return steps;
    }

    public static void main(String[] args) {
        for (long number = 1L; number < 11L; number++) {
            System.out.println("" + number + " takes " + hailstoneSteps(number) + " steps");
        }
    }
}
