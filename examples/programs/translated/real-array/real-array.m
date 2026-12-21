#import <stdio.h>
#import <math.h>
#import <stdlib.h>
#import <string.h>

// Writes a real using the shortest round-tripping decimal.
struct ut_real_text { char text[32]; };

static struct ut_real_text ut_real_text(double value) {
    if (isnan(value)) return (struct ut_real_text){"NaN"};
    if (isinf(value)) {
        return value < 0 ? (struct ut_real_text){"-Infinity"} : (struct ut_real_text){"Infinity"};
    }
    if (value == 0) {
        return signbit(value) ? (struct ut_real_text){"-0"} : (struct ut_real_text){"0"};
    }
    const double magnitude = value < 0 ? -value : value;

    char buffer[64];
    unsigned long long digits = 0;
    int scale = 0;
    unsigned long long minimum = 1;
    for (int precision = 0; precision < 17; ++precision, minimum *= 10) {
        snprintf(buffer, sizeof buffer, "%.*e", precision, magnitude);
        const char *marker = buffer;
        digits = 0;
        for (; *marker != "e"[0]; ++marker) {
            if (*marker != "."[0]) digits = digits * 10 + (unsigned)(*marker - "0"[0]);
        }
        scale = (int)strtol(marker + 1, NULL, 10) - precision;
        if (strtod(buffer, NULL) == magnitude) break;

        // A power of two can have unequal distances to its rounding boundaries.
        // Check the adjacent decimals when the nearest one does not round back.
        const unsigned long long lower = digits == minimum ? digits * 10 - 1 : digits - 1;
        const int lower_scale = digits == minimum ? scale - 1 : scale;
        snprintf(buffer, sizeof buffer, "%llue%d", lower, lower_scale);
        if (strtod(buffer, NULL) == magnitude) {
            digits = lower;
            scale = lower_scale;
            break;
        }
        snprintf(buffer, sizeof buffer, "%llue%d", digits + 1, scale);
        if (strtod(buffer, NULL) == magnitude) {
            ++digits;
            break;
        }
    }

    int length = snprintf(buffer, sizeof buffer, "%llu", digits);
    const int point = length + scale;
    while (length > 1 && buffer[length - 1] == "0"[0]) --length;
    struct ut_real_text result = {{0}};
    char *out = result.text;
    if (value < 0) *out++ = "-"[0];
    if (-6 < point && point <= 0) {
        *out++ = "0"[0];
        *out++ = "."[0];
        for (int zero = point; zero < 0; ++zero) *out++ = "0"[0];
        memcpy(out, buffer, (size_t)length);
    } else if (0 < point && point <= 21) {
        for (int index = 0; index < point; ++index) {
            *out++ = index < length ? buffer[index] : "0"[0];
        }
        if (point < length) {
            *out++ = "."[0];
            memcpy(out, buffer + point, (size_t)(length - point));
        }
    } else {
        *out++ = buffer[0];
        if (length > 1) {
            *out++ = "."[0];
            memcpy(out, buffer + 1, (size_t)(length - 1));
            out += length - 1;
        }
        const int exponent_length = snprintf(buffer, sizeof buffer, "e%+d", point - 1);
        memcpy(out, buffer, (size_t)exponent_length);
    }
    return result;
}

int main(void) {
    /* Real array values retain their fractional part when stored and read. */
    double measurements[] = {1.0, 2.5};
    measurements[0] = measurements[0] + 2.75;
    measurements[1] = measurements[1] - 43;
    printf("%d\n", (int) (sizeof measurements / sizeof measurements[0]));
    printf("%s\n", ut_real_text(measurements[0]).text);
    printf("%s\n", ut_real_text(measurements[1]).text);
    return 0;
}
