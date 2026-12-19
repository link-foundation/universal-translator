#include <stdio.h>

static int advance(int remaining, int first, int second) {
    if (remaining <= 0) {
        return first;
    }
    return advance(remaining - 1, second, first + second);
}

int fibonacci(int index) {
    return advance(index, 0, 1);
}

int main(void) {
    printf("%d\n", fibonacci(0));
    printf("%d\n", fibonacci(1));
    printf("%d\n", fibonacci(2));
    printf("%d\n", fibonacci(7));
    printf("%d\n", fibonacci(12));
    printf("%d\n", fibonacci(20));
    printf("%d\n", fibonacci(40));
    return 0;
}
