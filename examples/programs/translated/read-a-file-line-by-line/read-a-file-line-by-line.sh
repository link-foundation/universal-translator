#!/usr/bin/env bash
# Print each line of a UTF-8 file.

source "$(dirname "$0")/common_library.sh"

read_file_lines 'input.txt'
lines=("${REPLY_BYTES[@]}")
for (( index = 0; index < ${#lines[@]}; index++ )); do
    line=${lines[index]}
    print_line "$line"
done
