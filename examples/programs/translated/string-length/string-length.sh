#!/usr/bin/env bash
# Count the scalar values in a text

# Universal Translator Unicode scalar operation: ut_scalar_length
ut_scalar_length() {
    local LC_ALL=C.UTF-8
    builtin printf '%s' "${#1}"
}

input='a😀é'
printf '%s\n' "$(ut_scalar_length "$input")"
printf '%s\n' "$(ut_scalar_length '')"
