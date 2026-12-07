public final class Main {
    private static void printProgression(int start, int end, int stride) {
        for (int term = start; term <= end; term += stride) {
            System.out.println(term);
        }
    }

    public static void main(String[] args) {
        printProgression(-4, 7, 3);
        printProgression(0, 10, 5);
    }
}
