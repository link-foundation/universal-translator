// Compile as a JVM class with the translator's replayable random host.
public class Main {
    public static void main(String[] args) {
        int[] quarter = new int[511];
        int delta = 0;
        int pos = 1;
        while (pos < 511) {
            if (pos % 2 == 0) {
                delta = delta + 1;
            }
            quarter[pos] = quarter[pos - 1] + delta;
            pos = pos + 1;
        }
        int remaining = 10;
        while (remaining > 0) {
            int x = (int) MachineHostIO.random_below(256);
            int y = (int) MachineHostIO.random_below(256);
            int distance = x - y;
            if (distance < 0) {
                distance = y - x;
            }
            int answer = quarter[x + y] - quarter[distance];
            System.out.print(x);
            System.out.print(" ");
            System.out.print(y);
            System.out.print(" ");
            System.out.print(answer);
            System.out.print(" ");
            System.out.println(x * y);
            remaining = remaining - 1;
        }
    }
}
