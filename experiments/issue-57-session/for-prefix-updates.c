#include <stdio.h>

int main(void) {
    for (int i = 1; i <= 3; ++i) {
        printf("%d\n", i);
    }
    int i = 0;
    for (i = 3; i > 0; --i) {
        printf("%d\n", i);
    }
    return 0;
}
