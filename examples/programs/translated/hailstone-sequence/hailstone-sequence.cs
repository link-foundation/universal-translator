/* Hailstone sequence in C#: count the steps to reach 1 */

class Program {
    static long HailstoneSteps(long number) {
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

    static void Main() {
        for (long number = 1L; number < 11L; number++) {
            System.Console.WriteLine($"{number} takes {HailstoneSteps(number)} steps");
        }
    }
}
