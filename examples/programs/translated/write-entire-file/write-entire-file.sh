#!/usr/bin/env bash
# Copy the entire input file to a new file without changing its bytes.

source "$(dirname "$0")/common_library.sh"

read_file 'input.txt'
contents=$REPLY
write_file 'output.txt' "$contents"
