(module
  (import "env" "print_error_text" (func $error (param i32 i32)))
  (memory (export "memory") 1)
  (data (i32.const 24) "Goodbye, World!\0a")
  (func (export "main")
    i32.const 24
    i32.const 16
    call $error
  )
)
