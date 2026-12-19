#include <stdio.h>

int main(void) {
    for (int term = 1; term < 11; term++) {
        if (term % 5 == 0) {
            printf("%d\n", term);
            continue;
        }
        printf("%d, ", term);
    }
}
