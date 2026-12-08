public class BranchValues {
    public static void main(String[] args) {
        boolean[] toggles = new boolean[2];
        toggles[0] = !toggles[0];
        toggles[1] = !toggles[0];
        int[] numbers = new int[1];
        int value = 2;
        numbers[0] = value == 2 ? -1 : 5;
        System.out.println(toggles[0] ? 1 : 0);
        System.out.println(toggles[1] ? 1 : 0);
        System.out.println(numbers[0]);
    }
}
