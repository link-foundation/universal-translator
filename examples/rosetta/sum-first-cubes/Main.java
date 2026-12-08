public final class Main {
    public static void main(String[] args) {
        int triangle = 0;
        for (int term = 0; term < 50; term++) {
            triangle = triangle + term;
            System.out.println(triangle * triangle);
        }
    }
}
