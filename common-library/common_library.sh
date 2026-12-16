# shellcheck shell=bash
# Sourced by programs, not run on its own.
# Stream and file operations of the common library for Bash.

print_line() {
    write_text "$1"
    end_line
}

write_text() {
    if [[ $1 == *$'\xff'* ]]; then
        printf '%s' "$1" | LC_ALL=C tr '\377' '\000'
    else
        printf '%s' "$1"
    fi
}

write_integer() {
    printf '%d' "$1"
}

end_line() {
    printf '\n'
}

# Read exactly through LF, retaining a bare CR and the final partial line.
# 0xff is not a UTF-8 byte. It represents NUL until the output boundary.
read_line() {
    local LC_ALL=C byte
    REPLY=''
    while IFS= read -r -d '' -n 1 byte; do
        if [[ $byte == $'\n' ]]; then
            REPLY=${REPLY%$'\r'}
            break
        fi
        REPLY+=${byte:-$'\xff'}
    done
}

# Bash variables cannot hold NUL. Keep the bytes as unsigned decimal array
# elements and use the same packed argument as integer vector parameters.
read_file_bytes() {
    local dump
    dump=$(LC_ALL=C od -An -v -tu1 < "$1") || exit 1
    # The caller consumes this array separately from the scalar REPLY.
    # shellcheck disable=SC2034
    IFS=' ' read -r -a REPLY_BYTES <<< "${dump//$'\n'/ }"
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
