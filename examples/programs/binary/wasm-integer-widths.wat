(module
  (import "env" "print_integer" (func $print_i32 (param i32)))
  (import "env" "print_integer" (func $print_i64 (param i64)))
  (import "env" "print_newline" (func $newline))
  (import "env" "print_text" (func $print_text (param i32 i32)))
  (memory (export "memory") 1)
  (data (i32.const 16) "text")
  (func (export "main")
    (local $narrow i32)
    (local $wide i64)
    local.get $narrow
    call $print_i32
    call $newline
    i32.const -2147483648
    local.set $narrow
    local.get $narrow
    call $print_i32
    call $newline
    i32.const -42
    i32.const 2147483647
    call $print_i32
    drop
    call $newline
    i64.const 1099511627776
    local.tee $wide
    call $print_i64
    call $newline
    local.get $wide
    call $print_i64
    call $newline
    i32.const 17
    local.tee $narrow
    i32.const -17
    local.set $narrow
    call $print_i32
    call $newline
    local.get $narrow
    call $print_i32
    call $newline
    i32.const 16
    i32.const 4
    call $print_text
    call $newline))
