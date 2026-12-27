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

# Use a NUL delimiter so LF and CR remain ordinary input. A successful
# empty read consumed NUL, while EOF is the empty string.
read_character() {
    local LC_ALL=C.UTF-8
    if IFS= read -r -d '' -n 1 REPLY; then
        REPLY=${REPLY:-$'\xff'}
    else
        REPLY=''
    fi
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

append_file() {
    write_text "$2" >> "$1" || exit 1
}

is_file() { if [[ -f $1 ]]; then REPLY=1; else REPLY=0; fi; }
is_directory() { if [[ -d $1 ]]; then REPLY=1; else REPLY=0; fi; }
is_symlink() { if [[ -L $1 ]]; then REPLY=1; else REPLY=0; fi; }

# Expand names in byte order, including hidden files. Keep each name as
# one array element even when it contains a newline or shell metacharacters.
list_directory() {
    local LC_ALL=C name
    [[ -d $1 && -r $1 ]] || exit 1
    REPLY_BYTES=()
    while IFS= read -r -d '' name; do
        REPLY_BYTES+=("${name##*/}")
    done < <(
        unset GLOBIGNORE
        shopt -u failglob
        shopt -s nullglob dotglob
        for entry in "$1"/*; do printf '%s\0' "$entry"; done
    )
}

real_path() {
    IFS= read -r -d '' REPLY < <(realpath -ez -- "$1") || exit 1
}

file_size() {
    REPLY=$(stat -Lc %s -- "$1") || exit 1
}

make_directory() {
    [[ -d $1 ]] || mkdir -- "$1" || exit 1
}

remove_directory() { rmdir -- "$1" || exit 1; }
remove_file() { unlink -- "$1" || exit 1; }

# Use rename directly: mv can treat the destination as a parent directory.
rename_path() {
    python3 -I -c 'import os, sys; os.rename(sys.argv[1], sys.argv[2])' "$1" "$2" || exit 1
}

# Check the size and shrink the same open file. The truncate utility can
# create or extend a file if its path changes between the two operations.
try_truncate_file() {
    REPLY=0
    [[ -f $1 && $2 =~ ^[0-9]+$ ]] || return 0
    if python3 -I -c '
import os, stat, sys
try:
    size = int(sys.argv[2])
    with open(sys.argv[1], "r+b") as output:
        info = os.fstat(output.fileno())
        if not stat.S_ISREG(info.st_mode) or size >= info.st_size:
            sys.exit(1)
        output.truncate(size)
except OSError:
    sys.exit(1)
' "$1" "$2"; then
        REPLY=1
    fi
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

# Each background function has a private result pipe. Keep its PID so a
# failed child cannot silently supply a partially written integer.
thread_start() {
    local descriptor
    declare -F "$1" >/dev/null || exit 1
    exec {descriptor}< <("$1" && printf '%s\n' "$REPLY")
    REPLY=$descriptor:$!
}

thread_join() {
    local descriptor=${1%:*} pid=${1#*:}
    IFS= read -r -u "$descriptor" REPLY || exit 1
    exec {descriptor}<&-
    wait "$pid" || exit 1
}

# A single Python 3 coprocess owns the socket descriptors. NUL frames all
# three fields, including multiline messages. The Bash text sentinel is
# converted only at the socket boundary. Closing the script closes the pipe.
ut_tcp_request() {
    if [[ -z ${UT_TCP_PID:-} ]]; then
        coproc UT_TCP { python3 -I -c '
import socket
import sys

def fields():
    pending = b""
    while True:
        chunk = sys.stdin.buffer.read1(65536)
        if not chunk:
            return
        parts = (pending + chunk).split(b"\0")
        pending = parts.pop()
        yield from parts

sockets = {}
messages = fields()
for op, first, second in zip(messages, messages, messages):
    result = b""
    if op == b"listen":
        host = first.decode()
        family, _, _, _, address = socket.getaddrinfo(host, int(second), 0, socket.SOCK_STREAM)[0]
        sock = socket.socket(family)
        sock.bind(address)
        sock.listen()
    elif op == b"connect":
        sock = socket.create_connection((first.decode(), int(second)))
    elif op == b"accept":
        sock, _ = sockets[first].accept()
    elif op == b"port":
        result = str(sockets[first].getsockname()[1]).encode()
    elif op == b"close":
        sockets.pop(first).close()
    elif op == b"send":
        sockets[first].sendall(second.replace(b"\xff", b"\0"))
    elif op == b"receive":
        left = int(second)
        if left < 0:
            raise ValueError("Negative TCP receive count")
        data = bytearray()
        while left:
            chunk = sockets[first].recv(min(65536, left))
            if not chunk:
                raise EOFError("Incomplete TCP message")
            data.extend(chunk)
            left -= len(chunk)
        result = data.decode().encode().replace(b"\0", b"\xff")
    else:
        raise ValueError("Unknown TCP request")
    if op in (b"listen", b"connect", b"accept"):
        result = str(sock.fileno()).encode()
        sockets[result] = sock
    sys.stdout.buffer.write(result + b"\0")
    sys.stdout.buffer.flush()
'; }
    fi
    printf '%s\0' "$1" "$2" "${3-}" >&"${UT_TCP[1]}" || exit 1
    LC_ALL=C IFS= read -r -d '' -u "${UT_TCP[0]}" REPLY || exit 1
}

tcp_listen() { ut_tcp_request listen "$@"; }
tcp_connect() { ut_tcp_request connect "$@"; }
tcp_local_port() { ut_tcp_request port "$@"; }
tcp_accept() { ut_tcp_request accept "$@"; }
tcp_send() { ut_tcp_request send "$@"; }
tcp_receive() { ut_tcp_request receive "$@"; }
tcp_close() { ut_tcp_request close "$@"; }
