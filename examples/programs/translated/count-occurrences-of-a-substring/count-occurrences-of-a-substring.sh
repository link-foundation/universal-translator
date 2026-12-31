#!/usr/bin/env bash
# Count non-overlapping occurrences of a substring

# Universal Translator Unicode scalar operation: ut_scalar_length
ut_scalar_length() {
    local LC_ALL=C.UTF-8
    builtin printf '%s' "${#1}"
}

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

# Universal Translator Unicode scalar operation: ut_scalar_compare
ut_scalar_compare() {
    local LC_ALL=C left right i
    if [[ $1 == "$2" ]]; then
        REPLY=0
        return
    fi
    if [[ $1 != *$'\xff'* && $2 != *$'\xff'* ]]; then
        if [[ $1 < $2 ]]; then REPLY=-1; else REPLY=1; fi
        return
    fi
    for (( i = 0; i < ${#1} && i < ${#2}; ++i )); do
        left=${1:i:1}
        right=${2:i:1}
        if [[ $left != "$right" ]]; then
            if [[ $left == $'\xff' || ( $right != $'\xff' && $left < $right ) ]]; then
                REPLY=-1
            else
                REPLY=1
            fi
            return
        fi
    done
    REPLY="$(( (${#1} > ${#2}) - (${#1} < ${#2}) ))"
}

occurrences() {
    local haystack=$1 needle=$2
    local width
    width=$(ut_scalar_length "$needle")
    if (( width == 0 )); then
        REPLY=0; return
    fi
    local count=0
    local index=0
    local size
    size=$(ut_scalar_length "$haystack")
    while (( index + width <= size )); do
        ut_scalar_slice "$haystack" "$index" $((index + width))
        ut_scalar_compare "$REPLY" "$needle"
        if (( REPLY == 0 )); then
            count=$((count + 1))
            index=$((index + width))
        else
            index=$((index + 1))
        fi
    done
    REPLY=$count; return
}

occurrences '😀a😀a😀' '😀a'
echo "$REPLY"
occurrences 'aaaaa' 'aa'
echo "$REPLY"
occurrences '😀' ''
echo "$REPLY"
