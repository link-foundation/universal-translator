#import <stdio.h>

int main(void) {
    /* Real array values retain their fractional part when stored and read. */
    double measurements[] = {1.0, 2.5};
    measurements[0] = measurements[0] + 2.75;
    measurements[1] = measurements[1] - 43;
    printf("%d\n", (int) (sizeof measurements / sizeof measurements[0]));
    printf("%g\n", measurements[0]);
    printf("%g\n", measurements[1]);
    return 0;
}
