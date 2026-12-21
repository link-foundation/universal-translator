#!/usr/bin/env bash
# Compare texts in Unicode scalar order

# Universal Translator Unicode scalar operation: ut_scalar_compare
ut_scalar_compare() {
    local LC_ALL=C left right i
    for (( i = 0; i < ${#1} && i < ${#2}; ++i )); do
        left=${1:i:1}
        right=${2:i:1}
        if [[ $left != "$right" ]]; then
            if [[ $left == $'\xff' || ( $right != $'\xff' && $left < $right ) ]]; then
                builtin printf '%s' -1
            else
                builtin printf '%s' 1
            fi
            return
        fi
    done
    builtin printf '%s' "$(( (${#1} > ${#2}) - (${#1} < ${#2}) ))"
}

printf '%s\n' "$(ut_scalar_compare '😀' '')"
printf '%s\n' "$(ut_scalar_compare 'cat' 'catalog')"
printf '%s\n' "$(ut_scalar_compare 'café' 'café')"
printf '%s\n' "$(ut_scalar_compare 'é' 'é')"
