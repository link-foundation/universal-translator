/* Hailstone sequence in Objective-C: count the steps to reach 1 */

#import <stdio.h>

long long hailstoneSteps(long long number) {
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
        printf("%lld takes %lld steps\n", (long long) (number), (long long) (hailstoneSteps(number)));
    }
    return 0;
}
