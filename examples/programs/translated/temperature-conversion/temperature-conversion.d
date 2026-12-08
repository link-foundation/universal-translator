import std.stdio;

// Materializes a binary64 operand before evaluating the next operation.
pragma(inline, false) static double ut_binary64(double value) {
    return value;
}

// Writes a real using the shortest round-tripping decimal.
static string ut_real_text(double value) {
    import core.stdc.stdio : snprintf;
    import core.stdc.stdlib : strtod;
    import std.conv : to;
    import std.math : isNaN, isInfinity, signbit;

    if (isNaN(value)) return "NaN";
    const string sign = signbit(value) ? "-" : "";
    if (isInfinity(value)) return sign ~ "Infinity";
    if (value == 0) return sign ~ "0";
    const double magnitude = value < 0 ? -value : value;

    char[64] buffer;
    ulong digits;
    int scale;
    ulong minimum = 1;
    for (int precision = 0; precision < 17; ++precision, minimum *= 10) {
        const length = snprintf(buffer.ptr, buffer.length, "%.*e", precision, magnitude);
        size_t marker;
        digits = 0;
        for (; buffer[marker] != "e"[0]; ++marker) {
            if (buffer[marker] != "."[0]) digits = digits * 10 + buffer[marker] - "0"[0];
        }
        scale = to!int(buffer[marker + 1 .. length]) - precision;
        if (strtod(buffer.ptr, null) == magnitude) break;

        // A power of two can have unequal distances to its rounding boundaries.
        // Try the adjacent decimals when the nearest one does not round back.
        const lower = digits == minimum ? digits * 10 - 1 : digits - 1;
        const lowerScale = digits == minimum ? scale - 1 : scale;
        snprintf(buffer.ptr, buffer.length, "%llue%d", lower, lowerScale);
        if (strtod(buffer.ptr, null) == magnitude) {
            digits = lower;
            scale = lowerScale;
            break;
        }
        snprintf(buffer.ptr, buffer.length, "%llue%d", digits + 1, scale);
        if (strtod(buffer.ptr, null) == magnitude) {
            ++digits;
            break;
        }
    }

    string text = to!string(digits);
    const int point = cast(int) text.length + scale;
    while (text.length > 1 && text[$ - 1] == "0"[0]) text = text[0 .. $ - 1];
    enum zeros = "000000000000000000000";
    if (-6 < point && point <= 0) return sign ~ "0." ~ zeros[0 .. -point] ~ text;
    if (0 < point && point <= 21) {
        if (text.length <= point) return sign ~ text ~ zeros[0 .. point - text.length];
        return sign ~ text[0 .. point] ~ "." ~ text[point .. $];
    }
    const string fraction = text.length > 1 ? "." ~ text[1 .. $] : "";
    return sign ~ text[0 .. 1] ~ fraction ~ (point <= 0 ? "e" : "e+") ~ to!string(point - 1);
}

// Convert temperatures between Celsius and Fahrenheit
double toFahrenheit(double celsius) {
    return ut_binary64(ut_binary64(celsius * ut_binary64(9.0)) / ut_binary64(5.0)) + ut_binary64(32.0);
}

double toCelsius(double fahrenheit) {
    return ut_binary64(ut_binary64(fahrenheit - ut_binary64(32.0)) * ut_binary64(5.0)) / ut_binary64(9.0);
}

void main() {
    writeln(ut_real_text(toFahrenheit(37.5)));
    writeln(ut_real_text(toFahrenheit(-17.5)));
    writeln(ut_real_text(toCelsius(99.5)));
    writeln(ut_real_text(toCelsius(0.5)));
}
