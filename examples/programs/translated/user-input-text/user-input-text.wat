;; Read and print one line supplied on standard input.

(module
  (import "env" "print_integer" (func $print_integer (param i64)))
  (import "env" "print_text" (func $print_text (param i32 i32)))
  (import "env" "print_newline" (func $print_newline))
  (import "env" "print_text_value" (func $ut.print_text_value (param i64)))
  (import "env" "read_line" (func $ut.read_line (result i64)))
  (memory (export "memory") 256)

  (func $main (export "main")
    ;; @types _ text
    (local $line i64)
    call $ut.read_line
    local.set $line
    local.get $line
    call $ut.print_text_value
    call $print_newline
    return
  )
)
