public class RealArithmetic {
    private static double blend(double left, int adjust, double right) {
        double difference = left - right;
        if (adjust != 0) {
            difference = difference + 1.0;
        }
        return -(difference * right);
    }

    public static void main(String[] args) {
        System.out.println(blend(3.75, 1, 1.25));
        System.out.println(blend(-0.75, 0, 2.5));
        double zero = 0.0;
        System.out.println(blend(4.5, 0, 0.75) + zero);
    }
}
