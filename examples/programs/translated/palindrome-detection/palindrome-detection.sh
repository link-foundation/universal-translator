#!/usr/bin/env bash
# Check if a text reads the same in both directions

# Universal Translator Unicode scalar operation: ut_scalar_length
ut_scalar_length() {
    local LC_ALL=C.UTF-8
    builtin printf '%s' "${#1}"
}

# Universal Translator Unicode scalar operation: ut_scalar_at
ut_scalar_at() {
    local LC_ALL=C.UTF-8
    REPLY=''
    if [[ $2 =~ ^[0-9]+$ ]] && (( 10#$2 < ${#1} )); then
        REPLY=${1:10#$2:1}
    fi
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

palindrome() {
    local input=$1
    local size
    size=$(ut_scalar_length "$input")
    local index
    for (( index = 0; index < size; index++ )); do
        ut_scalar_at "$input" "$index"
        local first=$REPLY
        ut_scalar_at "$input" $((size - index - 1))
        local last=$REPLY
        ut_scalar_compare "$first" "$last"
        if (( REPLY != 0 )); then
            REPLY='no'; return
        fi
    done
    REPLY='yes'; return
}

palindrome '😀a😀'
echo "$REPLY"
palindrome '😀ab'
echo "$REPLY"
palindrome ''
echo "$REPLY"
