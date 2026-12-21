/* Hailstone sequence in C: count the steps to reach 1 */

#include <stdio.h>

long long hailstone_steps(long long number) {
    long long steps = 0LL;
    while (number != 1LL) {
        if (number % 2LL == 0LL) {
            number /= 2LL;
        } else {
            number = 3LL * number + 1LL;
        }
        steps += 1LL;
    }
    return steps;
}

int main(void) {
    for (long long number = 1LL; number < 11LL; number++) {
        printf("%lld takes %lld steps\n", (long long) (number), (long long) (hailstone_steps(number)));
    }
}
