#include <stdio.h>

typedef int ut_array_length;

static double update(double values[], ut_array_length length) {
    if (length == 0) {
        return 0.0;
    }
    values[0] += 1.0;
    return values[length - 1];
}

static double forward(double values[], ut_array_length length) {
    return update(values, length);
}

int main(void) {
    double samples[] = {1.5, 2.25};
    double empty[1];
    double last = forward(samples, (int) (sizeof samples / sizeof samples[0]));
    printf("%.17g %.17g\n", last, samples[0]);
    printf("%.17g\n", update((double[]){4.0}, 1));
    printf("%.17g\n", forward(empty, 0));
    return 0;
}
