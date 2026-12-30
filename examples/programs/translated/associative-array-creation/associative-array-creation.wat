(module
  (import "env" "print_integer" (func $print_integer (param i64)))
  (import "env" "print_text" (func $print_text (param i32 i32)))
  (import "env" "print_newline" (func $print_newline))
  (import "env" "map_create" (func $ut.map_create (result i64)))
  (import "env" "map_get" (func $ut.map_get (param i64 i64) (result i64)))
  (import "env" "map_set" (func $ut.map_set (param i64 i64 i64) (result i64)))
  (import "env" "map_size" (func $ut.map_size (param i64) (result i64)))
  (import "env" "text_value" (func $ut.text_value (param i32 i32) (result i64)))
  (memory (export "memory") 256)
  (data (i32.const 0) "blue")
  (data (i32.const 4) "red")

  (func $main (export "main")
    (local $colors i64)
    call $ut.map_create
    local.set $colors
    local.get $colors
    i32.const 0
    i32.const 4
    call $ut.text_value
    i64.const 2
    call $ut.map_set
    drop
    local.get $colors
    i32.const 4
    i32.const 3
    call $ut.text_value
    i64.const 1
    call $ut.map_set
    drop
    local.get $colors
    i32.const 0
    i32.const 4
    call $ut.text_value
    i64.const 3
    call $ut.map_set
    drop
    local.get $colors
    call $ut.map_size
    call $print_integer
    call $print_newline
    local.get $colors
    i32.const 0
    i32.const 4
    call $ut.text_value
    call $ut.map_get
    call $print_integer
    call $print_newline
    return
  )
)
