#!/usr/bin/env bash
# Compare texts in Unicode scalar order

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

ut_scalar_compare '😀' ''
echo "$REPLY"
ut_scalar_compare 'cat' 'catalog'
echo "$REPLY"
ut_scalar_compare 'café' 'café'
echo "$REPLY"
ut_scalar_compare 'é' 'é'
echo "$REPLY"
