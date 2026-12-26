#!/usr/bin/env bash
# Print each command-line argument in order.

source "$(dirname "$0")/common_library.sh"

process_arguments 0
arguments_list=("${REPLY_BYTES[@]}")
for (( index = 0; index < ${#arguments_list[@]}; index++ )); do
    argument=${arguments_list[index]}
    print_line "$argument"
done
