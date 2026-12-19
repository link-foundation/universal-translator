;; Compare texts in Unicode scalar order

(module
  (import "env" "print_integer" (func $print_integer (param i64)))
  (import "env" "print_text" (func $print_text (param i32 i32)))
  (import "env" "print_newline" (func $print_newline))
  (import "env" "text_scalar_compare" (func $ut.text_scalar_compare (param i64 i64) (result i64)))
  (import "env" "text_value" (func $ut.text_value (param i32 i32) (result i64)))
  (memory (export "memory") 256)
  (data (i32.const 0) "\F0\9F\98\80")
  (data (i32.const 4) "\EE\80\80")
  (data (i32.const 7) "cat")
  (data (i32.const 10) "catalog")
  (data (i32.const 17) "caf\C3\A9")
  (data (i32.const 22) "\C3\A9")
  (data (i32.const 24) "e\CC\81")

  (func $main (export "main")
    i32.const 0
    i32.const 4
    call $ut.text_value
    i32.const 4
    i32.const 3
    call $ut.text_value
    call $ut.text_scalar_compare
    call $print_integer
    call $print_newline
    i32.const 7
    i32.const 3
    call $ut.text_value
    i32.const 10
    i32.const 7
    call $ut.text_value
    call $ut.text_scalar_compare
    call $print_integer
    call $print_newline
    i32.const 17
    i32.const 5
    call $ut.text_value
    i32.const 17
    i32.const 5
    call $ut.text_value
    call $ut.text_scalar_compare
    call $print_integer
    call $print_newline
    i32.const 22
    i32.const 2
    call $ut.text_value
    i32.const 24
    i32.const 3
    call $ut.text_value
    call $ut.text_scalar_compare
    call $print_integer
    call $print_newline
    return
  )
)
