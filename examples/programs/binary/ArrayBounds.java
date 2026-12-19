public class ArrayBounds {
    public static void main(String[] args) {
        int[] numbers = new int[3];
        int write = 1;
        int read = 1;
        for (int step = 0; step < 1; step++) {
            numbers[write] = 7;
            System.out.println(numbers[read]);
        }
    }
}
