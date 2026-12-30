(module
  (import "env" "print_integer" (func $print_integer (param i64)))
  (import "env" "print_text" (func $print_text (param i32 i32)))
  (import "env" "print_newline" (func $print_newline))
  (import "env" "print_text_value" (func $ut.print_text_value (param i64)))
  (import "env" "tcp_accept" (func $ut.tcp_accept (param i64) (result i64)))
  (import "env" "tcp_close" (func $ut.tcp_close (param i64) (result i64)))
  (import "env" "tcp_connect" (func $ut.tcp_connect (param i64 i64) (result i64)))
  (import "env" "tcp_listen" (func $ut.tcp_listen (param i64 i64) (result i64)))
  (import "env" "tcp_local_port" (func $ut.tcp_local_port (param i64) (result i64)))
  (import "env" "tcp_receive" (func $ut.tcp_receive (param i64 i64) (result i64)))
  (import "env" "tcp_send" (func $ut.tcp_send (param i64 i64) (result i64)))
  (import "env" "text_value" (func $ut.text_value (param i32 i32) (result i64)))
  (memory (export "memory") 256)
  (data (i32.const 0) "127.0.0.1")
  (data (i32.const 9) "h\C3\A9")
  (data (i32.const 12) "okay")

  (func $open_listener (result i64)
    i32.const 0
    i32.const 9
    call $ut.text_value
    i64.const 0
    call $ut.tcp_listen
    return
  )

  (func $receive_message (param $stream i64) (param $byte_count i64) (result i64)
    ;; @types text _ _
    i64.const -9223372036854775808
    drop
    i32.const 1
    drop
    i32.const 0
    drop
    local.get $stream
    local.get $byte_count
    call $ut.tcp_receive
    return
  )

  (func $receive_request (param $stream i64) (result i64)
    ;; @types text _
    i64.const -9223372036854775808
    drop
    i32.const 1
    drop
    i32.const 0
    drop
    local.get $stream
    i64.const 3
    call $receive_message
    return
  )

  (func $disconnect (param $stream i64)
    local.get $stream
    call $ut.tcp_close
    drop
    return
  )

  (func $main (export "main")
    (local $listener i64)
    (local $port i64)
    (local $client i64)
    (local $server i64)
    call $open_listener
    local.set $listener
    local.get $listener
    call $ut.tcp_local_port
    local.set $port
    i32.const 0
    i32.const 9
    call $ut.text_value
    local.get $port
    call $ut.tcp_connect
    local.set $client
    local.get $listener
    call $ut.tcp_accept
    local.set $server
    local.get $client
    i32.const 9
    i32.const 3
    call $ut.text_value
    call $ut.tcp_send
    drop
    local.get $server
    call $receive_request
    call $ut.print_text_value
    call $print_newline
    local.get $server
    i32.const 12
    i32.const 4
    call $ut.text_value
    call $ut.tcp_send
    drop
    local.get $client
    i64.const 4
    call $ut.tcp_receive
    call $ut.print_text_value
    call $print_newline
    local.get $server
    call $disconnect
    local.get $client
    call $ut.tcp_close
    drop
    local.get $listener
    call $ut.tcp_close
    drop
    return
  )
)
