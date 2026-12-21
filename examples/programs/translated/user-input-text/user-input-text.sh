#!/usr/bin/env bash
# Read and print one line supplied on standard input.

source "$(dirname "$0")/common_library.sh"

read_line
line=$REPLY
print_line "$line"
