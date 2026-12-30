public class ArraySizes {
    private static int sizes(int size) {
        int[] numbers = new int[size];
        boolean[] flags = new boolean[size];
        double[] values = new double[size];
        return numbers.length + flags.length + values.length;
    }

    public static void main(String[] args) {
        System.out.println(sizes(0));
        System.out.println(sizes(3));
    }
}
