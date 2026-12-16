# shellcheck shell=bash
# Sourced by programs, not run on its own.
# Stream and file operations of the common library for Bash.

print_line() {
    printf '%s\n' "$1"
}

write_text() {
    printf '%s' "$1"
}

write_integer() {
    printf '%d' "$1"
}

end_line() {
    printf '\n'
}

# Bash variables cannot hold NUL. Keep the bytes as unsigned decimal array
# elements and use the same packed argument as integer vector parameters.
read_file_bytes() {
    local dump
    dump=$(LC_ALL=C od -An -v -tu1 < "$1") || exit 1
    IFS=' ' read -r -a REPLY <<< "${dump//$'\n'/ }"
}

write_file_bytes() {
    local byte encoded=''
    local -a values
    [[ $2 =~ ^[0-9\ ]*$ ]] || exit 1
    IFS=' ' read -r -a values <<< "$2"
    for byte in "${values[@]}"; do
        [[ $byte =~ ^(0|[1-9][0-9]{0,2})$ ]] && (( 10#$byte <= 255 )) || exit 1
    done
    if (( ${#values[@]} )); then
        printf -v encoded '\\%03o' "${values[@]}" || exit 1
    fi
    printf '%b' "$encoded" > "$1" || exit 1
}
