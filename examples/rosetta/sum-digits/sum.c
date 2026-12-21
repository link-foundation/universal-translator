#include <stdio.h>

int digits(int value, int base) {
    int sum = 0;
    while (value > 0) {
        sum += value % base;
        value /= base;
    }
    return sum;
}

int main(void) {
    printf("%d\n", digits(1, 10));
    printf("%d\n", digits(1234, 10));
    printf("%d\n", digits(254, 16));
    printf("%d\n", digits(3854, 16));
    printf("%d\n", digits(0, 7));
    printf("%d\n", digits(2147483647, 2));
    printf("%d\n", digits(46655, 36));
    return 0;
}
