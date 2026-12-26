#!/usr/bin/env bash
source "$(dirname "$0")/common_library.sh"

map_create
colors=$REPLY
map_set "$colors" 'blue' 2
map_set "$colors" 'red' 1
map_set "$colors" 'blue' 3
map_size "$colors"
echo "$REPLY"
map_get "$colors" 'blue'
echo "$REPLY"
