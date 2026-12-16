(module
  (import "env" "print_integer" (func $print (param i32)))
  (import "env" "print_newline" (func $newline))
  (func (export "main")
    i64.const 0
    i32.wrap_i64
    call $print
    call $newline
    i64.const 2147483647
    i32.wrap_i64
    call $print
    call $newline
    i64.const 2147483648
    i32.wrap_i64
    call $print
    call $newline
    i64.const 4294967295
    i32.wrap_i64
    call $print
    call $newline
    i64.const 4294967296
    i32.wrap_i64
    call $print
    call $newline
    i64.const -2147483648
    i32.wrap_i64
    call $print
    call $newline
    i64.const -2147483649
    i32.wrap_i64
    call $print
    call $newline
    i64.const -4294967297
    i32.wrap_i64
    call $print
    call $newline
    i64.const 9007199254740991
    i32.wrap_i64
    call $print
    call $newline
    i64.const -9007199254740991
    i32.wrap_i64
    call $print
    call $newline
  )
)
