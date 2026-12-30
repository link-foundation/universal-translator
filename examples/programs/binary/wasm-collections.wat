(module
  (import "env" "map_create" (func $map_create (result i64)))
  (import "env" "map_set" (func $map_set (param i64 i64 i64) (result i64)))
  (import "env" "map_get" (func $map_get (param i64 i64) (result i64)))
  (import "env" "stack_create" (func $stack_create (result i64)))
  (import "env" "stack_push" (func $stack_push (param i64 i64) (result i64)))
  (import "env" "stack_pop" (func $stack_pop (param i64) (result i64)))
  (import "env" "queue_create" (func $queue_create (result i64)))
  (import "env" "queue_enqueue" (func $queue_enqueue (param i64 i64) (result i64)))
  (import "env" "queue_dequeue" (func $queue_dequeue (param i64) (result i64)))
  (import "env" "show_integer" (func $show_integer (param i64) (result i64)))
  (import "env" "print_integer" (func $print_integer (param i64)))
  (import "env" "print_newline" (func $print_newline))
  (func (export "main")
    (local $items i64)
    (local $stack i64)
    (local $queue i64)
    call $map_create
    local.set $items
    local.get $items
    i64.const 7
    call $show_integer
    i64.const 4294967296
    call $map_set
    drop
    call $stack_create
    local.set $stack
    local.get $stack
    local.get $items
    i64.const 7
    call $show_integer
    call $map_get
    call $stack_push
    drop
    call $queue_create
    local.set $queue
    local.get $queue
    local.get $stack
    call $stack_pop
    call $queue_enqueue
    drop
    local.get $queue
    call $queue_dequeue
    call $print_integer
    call $print_newline
  )
)
