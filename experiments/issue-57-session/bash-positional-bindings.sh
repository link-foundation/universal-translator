#!/usr/bin/env bash

weightedSum() {
    local first=$1
    # Keep the second and third arguments in the same declaration.
    local second=$2 third=$3
    REPLY=$((first * 100 + second * 10 + third)); return
}

weightedSum 3 1 4
printf '%s\n' "$REPLY"
