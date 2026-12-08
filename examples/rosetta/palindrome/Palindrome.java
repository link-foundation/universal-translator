public final class Palindrome {
    public static void main(String[] args) throws java.io.IOException {
        long text = MachineHostIO.read_line();
        int front = 0;
        int back = (int) MachineHostIO.text_scalar_length(text) - 1;
        int mismatch = 0;
        while (front < back) {
            if (MachineHostIO.text_scalar_compare(
                    MachineHostIO.text_scalar_at(text, front),
                    MachineHostIO.text_scalar_at(text, back)) != 0) {
                mismatch = 1;
            }
            front++;
            back--;
        }
        if (mismatch != 0) {
            System.out.println("no");
        } else {
            System.out.println("yes");
        }
    }
}
