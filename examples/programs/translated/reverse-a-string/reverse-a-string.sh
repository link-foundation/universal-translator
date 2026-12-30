#!/usr/bin/env bash
# Reverse the scalar values in a text

# Universal Translator Unicode scalar operation: ut_scalar_characters
ut_scalar_characters() {
    local LC_ALL=C.UTF-8 i
    REPLY_BYTES=()
    for ((i=0; i<${#1}; i++)); do
        REPLY_BYTES+=("${1:i:1}")
    done
}

input='a😀é'
reversed=''
ut_scalar_characters "$input"
characters=("${REPLY_BYTES[@]}")
for (( index = 0; index < ${#characters[@]}; index++ )); do
    scalar=${characters[index]}
    reversed="$scalar$reversed"
done
echo "$reversed"
