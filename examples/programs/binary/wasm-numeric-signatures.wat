(module
  (import "env" "print_integer" (func $print32 (param i32)))
  (import "env" "print_integer" (func $print64 (param i64)))
  (import "env" "print_newline" (func $newline))
  (func $narrow (param i32 i64 i32) (result i32)
    local.get 0
    local.get 2
    i32.add
    local.tee 0)
  (func $wide (param i32 i64) (result i64)
    local.get 1
    i64.const 13
    i64.add)
  (func (export "main")
    i32.const 20
    i32.const 17
    i64.const 1099511627776
    call $wide
    i32.const 22
    call $narrow
    call $print32
    call $newline
    i32.const 17
    i64.const 1099511627776
    call $wide
    call $print64
    call $newline))
