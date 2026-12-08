public final class PrimitiveArrays {
    public static void main(String[] args) {
        int[] cells = new int[4];
        int[] alias = cells;
        alias[1] = -12;
        System.out.println(cells[0]);
        int original = cells[1];
        cells[1] = 4;
        System.out.println(original);
        alias = new int[2];
        alias[1] = 9;
        System.out.println(cells[1] + alias[0]);
        System.out.println(alias[1]);
        boolean[] open = new boolean[3];
        open[2] = true;
        System.out.println(open.length);
    }
}
