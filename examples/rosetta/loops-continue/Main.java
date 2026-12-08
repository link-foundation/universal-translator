public final class Main {
    public static void main(String[] args) {
        for (int index = 1; index < 11; index++) {
            if (index % 5 == 0) {
                System.out.println(index);
                continue;
            }
            System.out.print(index);
            System.out.print(", ");
        }
    }
}
