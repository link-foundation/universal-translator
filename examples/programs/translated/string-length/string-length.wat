;; Count the scalar values in a text

(module
  (import "env" "print_integer" (func $print_integer (param i64)))
  (import "env" "print_text" (func $print_text (param i32 i32)))
  (import "env" "print_newline" (func $print_newline))
  (import "env" "text_scalar_length" (func $ut.text_scalar_length (param i64) (result i64)))
  (import "env" "text_value" (func $ut.text_value (param i32 i32) (result i64)))
  (memory (export "memory") 256)
  (data (i32.const 0) "a\F0\9F\98\80e\CC\81")
  (data (i32.const 8) "")

  (func $main (export "main")
    ;; @types _ text
    (local $input i64)
    i32.const 0
    i32.const 8
    call $ut.text_value
    local.set $input
    local.get $input
    call $ut.text_scalar_length
    call $print_integer
    call $print_newline
    i32.const 8
    i32.const 0
    call $ut.text_value
    call $ut.text_scalar_length
    call $print_integer
    call $print_newline
    return
  )
)
