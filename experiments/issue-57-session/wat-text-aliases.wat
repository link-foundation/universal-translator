(module
  (import "env" "text_value" (func $word (param i32 i32) (result i64)))
  (import "env" "join_text" (func $join (param i64 i64) (result i64)))
  (import "env" "print_text_value" (func $write (param i64)))
  (import "env" "print_newline" (func $finish))
  (memory (export "memory") 1)
  (data (i32.const 0) "hi!")
  (func (export "main")
    i32.const 0
    i32.const 2
    call $word
    i32.const 2
    i32.const 1
    call $word
    call $join
    call $write
    call $finish
  )
)
