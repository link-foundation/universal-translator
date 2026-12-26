(module
  (import "env" "print_integer" (func $print_integer (param i64)))
  (import "env" "print_text" (func $print_text (param i32 i32)))
  (import "env" "print_newline" (func $print_newline))
  (import "env" "queue_create" (func $ut.queue_create (result i64)))
  (import "env" "queue_dequeue" (func $ut.queue_dequeue (param i64) (result i64)))
  (import "env" "queue_enqueue" (func $ut.queue_enqueue (param i64 i64) (result i64)))
  (import "env" "queue_peek" (func $ut.queue_peek (param i64) (result i64)))
  (import "env" "queue_size" (func $ut.queue_size (param i64) (result i64)))
  (memory (export "memory") 256)

  (func $main (export "main")
    (local $queue i64)
    call $ut.queue_create
    local.set $queue
    local.get $queue
    i64.const 1
    call $ut.queue_enqueue
    drop
    local.get $queue
    i64.const 2
    call $ut.queue_enqueue
    drop
    local.get $queue
    call $ut.queue_peek
    call $print_integer
    call $print_newline
    local.get $queue
    call $ut.queue_dequeue
    call $print_integer
    call $print_newline
    local.get $queue
    call $ut.queue_dequeue
    call $print_integer
    call $print_newline
    local.get $queue
    call $ut.queue_size
    call $print_integer
    call $print_newline
    return
  )
)
