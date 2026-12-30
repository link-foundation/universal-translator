#!/usr/bin/env bash
source "$(dirname "$0")/common_library.sh"

map_create
colors=$REPLY
map_set "$colors" 'red' 3
map_set "$colors" 'blue' 2
map_set "$colors" 'amber' 1
map_keys "$colors"
keys=("${REPLY_BYTES[@]}")
for (( index = 0; index < ${#keys[@]}; index++ )); do
    key=${keys[index]}
    map_get "$colors" "$key"
    echo "$key $REPLY"
done
