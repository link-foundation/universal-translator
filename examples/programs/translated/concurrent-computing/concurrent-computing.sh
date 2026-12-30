#!/usr/bin/env bash
source "$(dirname "$0")/common_library.sh"

count() {
    REPLY=$((6 * 7)); return
}

double() {
    REPLY=$((2 * 11)); return
}

start_count() {
    thread_start 'count'; return
}

collect() {
    local worker=$1
    thread_join "$worker"; return
}

start_count
first=$REPLY
thread_start 'double'
second=$REPLY
collect "$first"
echo "$REPLY"
thread_join "$second"
echo "$REPLY"
