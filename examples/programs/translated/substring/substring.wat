;; Extract a range by scalar position

(module
  (import "env" "print_integer" (func $print_integer (param i64)))
  (import "env" "print_text" (func $print_text (param i32 i32)))
  (import "env" "print_newline" (func $print_newline))
  (import "env" "print_text_value" (func $ut.print_text_value (param i64)))
  (import "env" "text_scalar_slice" (func $ut.text_scalar_slice (param i64 i64 i64) (result i64)))
  (import "env" "text_value" (func $ut.text_value (param i32 i32) (result i64)))
  (memory (export "memory") 256)
  (data (i32.const 0) "a\F0\9F\98\80e\CC\81z")

  (func $main (export "main")
    ;; @types _ text
    (local $input i64)
    i32.const 0
    i32.const 9
    call $ut.text_value
    local.set $input
    local.get $input
    i64.const 1
    i64.const 4
    call $ut.text_scalar_slice
    call $ut.print_text_value
    call $print_newline
    local.get $input
    i64.const -2
    i64.const 2
    call $ut.text_scalar_slice
    call $ut.print_text_value
    call $print_newline
    local.get $input
    i64.const 4
    i64.const 2
    call $ut.text_scalar_slice
    call $ut.print_text_value
    call $print_newline
    return
  )
)
