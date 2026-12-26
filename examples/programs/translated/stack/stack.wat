(module
  (import "env" "print_integer" (func $print_integer (param i64)))
  (import "env" "print_text" (func $print_text (param i32 i32)))
  (import "env" "print_newline" (func $print_newline))
  (import "env" "stack_create" (func $ut.stack_create (result i64)))
  (import "env" "stack_peek" (func $ut.stack_peek (param i64) (result i64)))
  (import "env" "stack_pop" (func $ut.stack_pop (param i64) (result i64)))
  (import "env" "stack_push" (func $ut.stack_push (param i64 i64) (result i64)))
  (import "env" "stack_size" (func $ut.stack_size (param i64) (result i64)))
  (memory (export "memory") 256)

  (func $main (export "main")
    (local $stack i64)
    call $ut.stack_create
    local.set $stack
    local.get $stack
    i64.const 1
    call $ut.stack_push
    drop
    local.get $stack
    i64.const 2
    call $ut.stack_push
    drop
    local.get $stack
    call $ut.stack_peek
    call $print_integer
    call $print_newline
    local.get $stack
    call $ut.stack_pop
    call $print_integer
    call $print_newline
    local.get $stack
    call $ut.stack_pop
    call $print_integer
    call $print_newline
    local.get $stack
    call $ut.stack_size
    call $print_integer
    call $print_newline
    return
  )
)
