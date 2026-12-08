public class IntegerLoops {
    public static void main(String[] args) {
        int iterations = 0;
        for (int outer = 0; outer < 3; outer++) {
            for (int inner = 0; inner < outer; inner++) {
                iterations++;
                System.out.println(outer);
            }
        }
        int skipped = 5;
        while (skipped < 0) {
            System.out.println(-1);
            skipped++;
        }
        System.out.println(iterations);
    }
}
