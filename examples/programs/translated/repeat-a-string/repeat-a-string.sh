#!/usr/bin/env bash
# Repeat a text a given number of times
repeat() {
    local text=$1 count=$2
    local result=''
    local index
    for (( index = 0; index < count; index++ )); do
        result="$result$text"
    done
    REPLY=$result; return
}

repeat 'ha' 5
echo "$REPLY"
repeat '*' 3
echo "$REPLY"
