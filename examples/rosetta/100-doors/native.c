#include <stdio.h>

int main(void) {
    int opened[101] = {0};
    for (int pass = 1; pass <= 100; pass++) {
        int door = pass;
        while (door <= 100) {
            opened[door] = 1 - opened[door];
            door += pass;
        }
    }
    for (int door = 1; door <= 100; door++) {
        if (opened[door] == 1) {
            printf("%d\n", door);
        }
    }
    return 0;
}
