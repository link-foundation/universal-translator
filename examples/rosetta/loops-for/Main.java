public final class Main {
    public static void main(String[] args) {
        for (int width = 1; width <= 5; ++width) {
            for (int column = 0; column < width; ++column) {
                System.out.print("*");
            }
            System.out.println();
        }
    }
}
