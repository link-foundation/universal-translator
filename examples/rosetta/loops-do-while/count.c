#include <stdio.h>

int main(void) {
    int n = 0;
    do {
        n += 1;
        printf("%d\n", n);
    } while (n % 6 != 0);
}
