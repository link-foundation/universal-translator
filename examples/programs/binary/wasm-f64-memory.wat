(module
  (import "env" "print_integer" (func $print_integer (param i32)))
  (import "env" "print_real" (func $print_real (param f64)))
  (import "env" "print_newline" (func $newline))
  (memory 1)
  (data (i32.const 16) "\00\00\00\00\00\00\00\80")

  (func $store (param $base i32) (param $value f64)
    local.get $base
    local.get $value
    f64.store offset=1 align=1)

  (func (export "main")
    i32.const 0
    f64.const 0.1
    call $store
    i32.const 1
    i32.load align=1
    call $print_integer
    call $newline
    i32.const 5
    i32.load align=1
    call $print_integer
    call $newline
    i32.const 1
    f64.load align=1
    call $print_real
    call $newline

    ;; Write negative zero to the last eight bytes, then observe its high word.
    i32.const 65527
    i32.const 16
    f64.load
    call $store
    i32.const 65532
    i32.load
    call $print_integer
    call $newline))
