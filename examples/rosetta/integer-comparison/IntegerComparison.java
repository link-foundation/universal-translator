public final class IntegerComparison {
    public static void main(String[] args) throws java.io.IOException {
        long first = MachineHostIO.read_line();
        long second = MachineHostIO.read_line();
        long zero = MachineHostIO.text_value("0");
        long minus = MachineHostIO.text_value("-");
        long plus = MachineHostIO.text_value("+");
        int leftSize = (int) MachineHostIO.text_scalar_length(first);
        int rightSize = (int) MachineHostIO.text_scalar_length(second);
        int leftSign = 1;
        int rightSign = 1;
        int leftStart = 0;
        int rightStart = 0;
        if (MachineHostIO.text_scalar_compare(MachineHostIO.text_scalar_at(first, 0), minus) == 0) {
            leftSign = -1;
            leftStart = 1;
        }
        if (MachineHostIO.text_scalar_compare(MachineHostIO.text_scalar_at(first, 0), plus) == 0) {
            leftStart = 1;
        }
        if (MachineHostIO.text_scalar_compare(MachineHostIO.text_scalar_at(second, 0), minus) == 0) {
            rightSign = -1;
            rightStart = 1;
        }
        if (MachineHostIO.text_scalar_compare(MachineHostIO.text_scalar_at(second, 0), plus) == 0) {
            rightStart = 1;
        }

        for (int i = leftStart; i < leftSize; i++) {
            if (i == leftStart &&
                    MachineHostIO.text_scalar_compare(MachineHostIO.text_scalar_at(first, i), zero) == 0) {
                leftStart++;
            }
        }
        for (int i = rightStart; i < rightSize; i++) {
            if (i == rightStart &&
                    MachineHostIO.text_scalar_compare(MachineHostIO.text_scalar_at(second, i), zero) == 0) {
                rightStart++;
            }
        }
        int leftDigits = leftSize - leftStart;
        int rightDigits = rightSize - rightStart;
        if (leftDigits == 0) {
            leftSign = 1;
        }
        if (rightDigits == 0) {
            rightSign = 1;
        }

        int order = leftSign - rightSign;
        if (order == 0) {
            order = leftDigits - rightDigits;
            if (order == 0) {
                for (int i = 0; i < leftDigits; i++) {
                    if (order == 0) {
                        order = (int) MachineHostIO.text_scalar_compare(
                                MachineHostIO.text_scalar_at(first, leftStart + i),
                                MachineHostIO.text_scalar_at(second, rightStart + i));
                    }
                }
            }
            if (leftSign < 0) {
                order = -order;
            }
        }
        if (order < 0) {
            System.out.println("less");
        }
        if (order == 0) {
            System.out.println("equal");
        }
        if (order > 0) {
            System.out.println("greater");
        }
    }
}
