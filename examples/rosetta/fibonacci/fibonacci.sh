#!/usr/bin/env bash

fibonacci() {
    local remaining=$1
    local first=0
    local second=1
    while (( remaining > 0 )); do
        local sum=$((first + second))
        first=$second
        second=$sum
        remaining=$((remaining - 1))
    done
    echo "$first"
}

fibonacci 0
fibonacci 1
fibonacci 2
fibonacci 7
fibonacci 12
fibonacci 20
fibonacci 40
