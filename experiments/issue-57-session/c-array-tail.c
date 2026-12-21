#include <stdio.h>

int main(void) {
    double values[5] = {-0.0, 0.0, 2.5};
    for (int index = 0; index < 5; index++) {
        printf("%g\n", values[index]);
    }
    return 0;
}
