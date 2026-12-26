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

# Integer handles name a pair of indexed arrays. Keep keys sorted as data,
# never as shell subscripts. All operations run in the caller's shell.
ut_collection_count=0
ut_collection_create() {
    ut_collection_count=$((ut_collection_count + 1))
    REPLY=$ut_collection_count
    declare -ga "ut_values_$REPLY" "ut_keys_$REPLY"
}

ut_collection_check() {
    if [[ ! $1 =~ ^[1-9][0-9]*$ ]] || (( $1 > ut_collection_count )); then
        echo 'Invalid collection handle' >&2
        exit 1
    fi
}

map_create() { ut_collection_create; }
stack_create() { ut_collection_create; }
queue_create() { ut_collection_create; }

map_set() {
    ut_collection_check "$1"
    local LC_ALL=C i
    local -n ordered_keys="ut_keys_$1" ordered_values="ut_values_$1"
    for ((i=0; i<${#ordered_keys[@]}; i++)); do
        if [[ ${ordered_keys[i]} == "$2" ]]; then
            ordered_values[i]=$3
            return
        fi
        [[ ${ordered_keys[i]} < $2 ]] || break
    done
    ordered_keys=("${ordered_keys[@]:0:i}" "$2" "${ordered_keys[@]:i}")
    ordered_values=("${ordered_values[@]:0:i}" "$3" "${ordered_values[@]:i}")
}

ut_map_find() {
    ut_collection_check "$1"
    local i
    local -n search_keys="ut_keys_$1"
    for i in "${!search_keys[@]}"; do
        if [[ ${search_keys[i]} == "$2" ]]; then
            REPLY=$i
            return
        fi
    done
    return 1
}

map_get() {
    ut_map_find "$@" || { echo 'Missing map key' >&2; exit 1; }
    local -n stored_values="ut_values_$1"
    REPLY=${stored_values[REPLY]}
}

map_has() {
    if ut_map_find "$@"; then REPLY=1; else REPLY=0; fi
}

map_keys() {
    ut_collection_check "$1"
    local -n stored_keys="ut_keys_$1"
    # The caller reads this array after map_keys returns.
    # shellcheck disable=SC2034
    REPLY_BYTES=("${stored_keys[@]}")
}

map_size() {
    ut_collection_check "$1"
    local -n counted_values="ut_values_$1"
    REPLY=${#counted_values[@]}
}

stack_size() { map_size "$1"; }
queue_size() { map_size "$1"; }

stack_push() {
    ut_collection_check "$1"
    local -n stack_values="ut_values_$1"
    stack_values+=("$2")
}

queue_enqueue() { stack_push "$@"; }

ut_peek() {
    map_size "$1"
    (( REPLY > 0 )) || { echo 'Empty collection' >&2; exit 1; }
    local -n entries_values="ut_values_$1"
    REPLY=${entries_values[$2]}
}

stack_peek() { ut_peek "$1" -1; }
queue_peek() { ut_peek "$1" 0; }

stack_pop() {
    stack_peek "$1"
    local -n top_values="ut_values_$1"
    unset "top_values[${#top_values[@]}-1]"
}

queue_dequeue() {
    queue_peek "$1"
    local -n queue_values="ut_values_$1"
    queue_values=("${queue_values[@]:1}")
}

# Capture the script's arguments before entering any translated function.
ut_script_arguments=("$0" "$@")
process_arguments() {
    REPLY_BYTES=("${ut_script_arguments[@]:1}")
    if [[ $1 == 1 ]]; then
        REPLY_BYTES=("${ut_script_arguments[@]}")
    fi
}

# The final marker keeps command substitution from trimming trailing LF.
read_file() {
    REPLY=$(LC_ALL=C tr '\000' '\377' < "$1" && printf '.') || exit 1
    REPLY=${REPLY%.}
}

write_file() {
    write_text "$2" > "$1" || exit 1
}

read_file_lines() {
    local line
    read_file "$1"
    REPLY_BYTES=()
    while IFS= read -r line; do
        REPLY_BYTES+=("${line%$'\r'}")
    done < <(printf '%s' "$REPLY")
    if [[ -n $line ]]; then
        REPLY_BYTES+=("$line")
    fi
}
