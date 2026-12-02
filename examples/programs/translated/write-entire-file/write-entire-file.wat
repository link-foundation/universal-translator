;; Copy the entire input file to a new file without changing its bytes.

(module
  (import "env" "print_integer" (func $print_integer (param i64)))
  (import "env" "print_text" (func $print_text (param i32 i32)))
  (import "env" "print_newline" (func $print_newline))
  (import "env" "read_file" (func $ut.read_file (param i64) (result i64)))
  (import "env" "text_value" (func $ut.text_value (param i32 i32) (result i64)))
  (import "env" "write_file" (func $ut.write_file (param i64 i64) (result i64)))
  (memory (export "memory") 256)
  (data (i32.const 0) "input.txt")
  (data (i32.const 9) "output.txt")

  (func $main (export "main")
    ;; @types _ text
    (local $contents i64)
    i32.const 0
    i32.const 9
    call $ut.text_value
    call $ut.read_file
    local.set $contents
    i32.const 9
    i32.const 10
    call $ut.text_value
    local.get $contents
    call $ut.write_file
    drop
    return
  )
)
