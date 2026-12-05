public class Main {
    public static void main(String[] args) {
        boolean[] open = new boolean[100];
        for (int pass = 1; pass <= open.length; pass++) {
            for (int door = pass - 1; door < open.length; door += pass) {
                open[door] = !open[door];
            }
        }
        for (int door = 0; door < open.length; door++) {
            if (open[door]) {
                System.out.println(door + 1);
            }
        }
    }
}
