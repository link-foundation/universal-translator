/* Compile with generate-runtime.mjs to embed this routine in native output. */
extern int snprintf(char *, unsigned long, const char *, ...);
extern double strtod(const char *, char **);
extern int fputs(const char *, void *);
extern void *stdout;

void ut_print_real(double value) {
    if (value != value) {
        fputs("NaN", stdout);
        return;
    }
    if (__builtin_isinf(value)) {
        fputs(value < 0 ? "-Infinity" : "Infinity", stdout);
        return;
    }
    if (value == 0) {
        fputs(__builtin_signbit(value) ? "-0" : "0", stdout);
        return;
    }
    char text[64];
    char digits[24];
    unsigned long long coefficient = 0;
    int exponent = 0;
    int precision;
    double positive = value < 0 ? -value : value;
    for (precision = 1; precision <= 17; precision++) {
        /* Round to the nearest decimal with this many significant digits. */
        snprintf(text, sizeof(text), "%.*e", precision - 1, positive);
        const char *cursor = text;
        coefficient = 0;
        for (; *cursor != 'e'; cursor++)
            if (*cursor != '.')
                coefficient = 10 * coefficient + *cursor - '0';
        int magnitude = 0;
        for (const char *digit = cursor + 2; *digit; digit++)
            magnitude = 10 * magnitude + *digit - '0';
        exponent = (cursor[1] == '-' ? -magnitude : magnitude) - precision + 1;
        double rounded = strtod(text, 0);
        if (rounded == positive)
            break;
        // A power of two can have an asymmetric rounding interval. Check
        // the adjacent decimal towards the input if the closest one fails.
        unsigned long long adjacent = rounded < positive
            ? coefficient + 1 : coefficient - 1;
        int adjacent_exponent = exponent;
        if (rounded > positive) {
            unsigned long long first = 1;
            for (int digit = 1; digit < precision; digit++)
                first *= 10;
            if (coefficient == first) {
                adjacent = coefficient * 10 - 1;
                adjacent_exponent--;
            }
        }
        snprintf(text, sizeof(text), "%llue%d", adjacent, adjacent_exponent);
        if (strtod(text, 0) == positive) {
            coefficient = adjacent;
            exponent = adjacent_exponent;
            break;
        }
    }
    while (coefficient % 10 == 0) {
        coefficient /= 10;
        exponent++;
    }
    int length = snprintf(digits, sizeof(digits), "%llu", coefficient);
    int magnitude = exponent + length - 1;
    char *out = text;
    if (value < 0)
        *out++ = '-';
    if (magnitude < -6 || magnitude >= 21) {
        *out++ = digits[0];
        if (length > 1) {
            *out++ = '.';
            for (int index = 1; index < length; index++)
                *out++ = digits[index];
        }
        snprintf(out, sizeof(text) - (out - text), "e%+d", magnitude);
    } else {
        int point = length + exponent;
        if (point <= 0) {
            *out++ = '0';
            *out++ = '.';
            for (int index = point; index < 0; index++)
                *out++ = '0';
        }
        int end = point > length ? point : length;
        for (int index = 0; index < end; index++) {
            if (index && index == point)
                *out++ = '.';
            *out++ = index < length ? digits[index] : '0';
        }
        *out = 0;
    }
    fputs(text, stdout);
}

/* Remainder by binary long division, with no libm dependency. The scaled
 * divisor and each subtraction are exact in binary64. */
double ut_real_remainder(double dividend, double divisor) {
    double left = __builtin_fabs(dividend);
    double right = __builtin_fabs(divisor);
    if (__builtin_isinf(left) || right == 0 || left != left || right != right)
        return __builtin_nan("");
    if (left < right)
        return dividend;
    double scaled = right;
    while (scaled + scaled <= left)
        scaled *= 2;
    while (scaled >= right) {
        if (left >= scaled)
            left -= scaled;
        scaled *= 0.5;
    }
    return __builtin_copysign(left, dividend);
}
