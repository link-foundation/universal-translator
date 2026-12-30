#!/usr/bin/env bash
source "$(dirname "$0")/common_library.sh"

open_listener() {
    tcp_listen '127.0.0.1' 0; return
}

receive_message() {
    local stream=$1 byte_count=$2
    tcp_receive "$stream" "$byte_count"; return
}

receive_request() {
    local stream=$1
    receive_message "$stream" 3; return
}

disconnect() {
    local stream=$1
    tcp_close "$stream"
}

open_listener
listener=$REPLY
tcp_local_port "$listener"
port=$REPLY
tcp_connect '127.0.0.1' "$port"
client=$REPLY
tcp_accept "$listener"
server=$REPLY
tcp_send "$client" 'hé'
receive_request "$server"
print_line "$REPLY"
tcp_send "$server" 'okay'
tcp_receive "$client" 4
print_line "$REPLY"
disconnect "$server"
tcp_close "$client"
tcp_close "$listener"
