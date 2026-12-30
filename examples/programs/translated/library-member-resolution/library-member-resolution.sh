#!/usr/bin/env bash
# Universal Translator UTF-16 operation: ut_utf16_length
ut_utf16_length() {
    local LC_ALL=C.UTF-8 i code units=0
    for (( i = 0; i < ${#1}; ++i )); do
        builtin printf -v code '%d' "'${1:i:1}"
        (( units += 1 + (code > 65535) ))
    done
    builtin printf '%s' "$units"
}

# Universal Translator rounding operation: ut_integer_abs
ut_integer_abs() {
    printf '%s' "${1#-}"
}

# Find an absolute value and count the elements of an array and a string.
signed_value=-4
items=(1 2 3)
text='a😀'
printf '%s\n' "$(ut_integer_abs "$signed_value")"
echo "${#items[@]}"
printf '%s\n' "$(ut_utf16_length "$text")"
