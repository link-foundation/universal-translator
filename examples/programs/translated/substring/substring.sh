#!/usr/bin/env bash
# Extract a range by scalar position

# Universal Translator Unicode scalar operation: ut_scalar_slice
ut_scalar_slice() {
    local LC_ALL=C.UTF-8
    local first=0 last=0
    REPLY=''
    if [[ $2 =~ ^[0-9]+$ ]]; then first=$((10#$2)); fi
    if [[ $3 =~ ^[0-9]+$ ]]; then last=$((10#$3)); fi
    if (( last > ${#1} )); then last=${#1}; fi
    if (( first < last )); then REPLY=${1:first:last-first}; fi
}

input='a😀éz'
ut_scalar_slice "$input" 1 4
echo "$REPLY"
ut_scalar_slice "$input" -2 2
echo "$REPLY"
ut_scalar_slice "$input" 4 2
echo "$REPLY"
