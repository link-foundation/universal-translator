#!/usr/bin/env bash
# Universal Translator binary64 operation: ut_real_arithmetic
ut_real_arithmetic() {
    REPLY=$(LC_ALL=C awk -v op="$1" -v lhs="$2" -v rhs="$3" 'BEGIN {
        if (op == 1) value = lhs + rhs
        else if (op == 2) value = lhs - rhs
        else if (op == 3) value = lhs * rhs
        else if (op == 4) value = lhs / rhs
        else exit 1
        printf "%.17g", value
    }')
}

# Real array values retain their fractional part when stored and read.
measurements=(1.0 2.5)
ut_real_arithmetic 1 "${measurements[0]}" 2.75
measurements[0]=$REPLY
ut_real_arithmetic 2 "${measurements[1]}" 43
measurements[1]=$REPLY
echo "${#measurements[@]}"
echo "${measurements[0]}"
echo "${measurements[1]}"
