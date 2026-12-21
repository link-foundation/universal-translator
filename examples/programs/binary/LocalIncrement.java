public class LocalIncrement {
    public static void main(String[] args) {
        int value = 2147483647;
        System.out.println(value++);
        System.out.println(value);
        System.out.println(--value);
        value -= 128;
        value += 127;
        System.out.println(value);
        value += 32767;
        System.out.println(value);
        value -= 32768;
        System.out.println(value);
    }
}
