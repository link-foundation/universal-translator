#!/usr/bin/env bash
# Universal Translator binary64 operation: ut_real_arithmetic
ut_real_arithmetic() {
    REPLY=$(LC_ALL=C awk -v op="$1" -v lhs="$2" -v rhs="$3" 'BEGIN {
        if (op == 1) value = lhs + rhs
        else if (op == 2) value = lhs - rhs
        else if (op == 3) value = lhs * rhs
        else if (op == 4 && rhs + 0 != 0) value = lhs / rhs
        else exit 1
        result = sprintf("%.17g", value)
        if (result ~ /[iInN]/) exit 1
        printf "%s", result
    }') || exit 1
}

# Convert temperatures between Celsius and Fahrenheit
to_fahrenheit() {
    local celsius=$1
    ut_real_arithmetic 3 "$celsius" 9.0
    ut_real_arithmetic 4 "$REPLY" 5.0
    ut_real_arithmetic 1 "$REPLY" 32.0; return
}

to_celsius() {
    local fahrenheit=$1
    ut_real_arithmetic 2 "$fahrenheit" 32.0
    ut_real_arithmetic 3 "$REPLY" 5.0
    ut_real_arithmetic 4 "$REPLY" 9.0; return
}

to_fahrenheit 37.5
echo "$REPLY"
to_fahrenheit -17.5
echo "$REPLY"
to_celsius 99.5
echo "$REPLY"
to_celsius 0.5
echo "$REPLY"
